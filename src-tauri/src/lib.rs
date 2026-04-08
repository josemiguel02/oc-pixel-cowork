use tauri::{Emitter, Manager};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let app = tauri::Builder::default()
    .plugin(tauri_plugin_shell::init())
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }

      let backend = BackendConfig::from_env();

      if !cfg!(debug_assertions) {
        let child = spawn_backend_sidecar(&app.handle(), &backend)
          .map_err(|error| format!("failed to spawn backend sidecar: {error}"))?;
        app.manage(BackendProcess(std::sync::Mutex::new(Some(child))));
      }

      wait_for_backend_health(&backend, std::time::Duration::from_secs(45))
        .map_err(|error| format!("backend did not become ready: {error}"))?;

      app.emit(
        "backend-ready",
        BackendReadyPayload {
          host: backend.host.clone(),
          port: backend.port,
          mode: if cfg!(debug_assertions) {
            "external".to_string()
          } else {
            "sidecar".to_string()
          },
        },
      )
      .map_err(|error| format!("failed to emit backend-ready event: {error}"))?;

      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building tauri application");

  app.run(|app_handle, event| {
    if matches!(event, tauri::RunEvent::ExitRequested { .. } | tauri::RunEvent::Exit) {
      shutdown_backend(app_handle);
    }
  });
}

#[derive(Clone)]
struct BackendConfig {
  host: String,
  port: u16,
}

impl BackendConfig {
  fn from_env() -> Self {
    let host = std::env::var("BACKEND_HOST")
      .ok()
      .filter(|value| !value.trim().is_empty())
      .unwrap_or_else(|| "127.0.0.1".to_string());

    let port = std::env::var("BACKEND_PORT")
      .ok()
      .and_then(|value| value.parse::<u16>().ok())
      .unwrap_or(3333);

    Self { host, port }
  }

  fn backend_dir(&self, app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    let resource_dir = app
      .path()
      .resource_dir()
      .map_err(|error| format!("could not resolve resource directory: {error}"))?;
    Ok(resource_dir.join("backend"))
  }

  fn backend_entry(&self, app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    let path = self.backend_dir(app)?.join("dist").join("index.js");
    if path.exists() {
      return Ok(path);
    }
    Err(format!("backend entry file does not exist at {}", path.display()))
  }
}

#[derive(Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct BackendReadyPayload {
  host: String,
  port: u16,
  mode: String,
}

struct BackendProcess(std::sync::Mutex<Option<tauri_plugin_shell::process::CommandChild>>);

fn spawn_backend_sidecar(
  app: &tauri::AppHandle,
  backend: &BackendConfig,
) -> Result<tauri_plugin_shell::process::CommandChild, String> {
  use tauri_plugin_shell::ShellExt;

  let backend_entry = backend.backend_entry(app)?;
  let backend_dir = backend.backend_dir(app)?;

  let (mut _events, child) = app
    .shell()
    .sidecar("backend-node")
    .map_err(|error| format!("could not resolve sidecar binary: {error}"))?
    .arg(backend_entry.to_string_lossy().to_string())
    .current_dir(backend_dir)
    .env("NODE_ENV", "production")
    .env("HOST", &backend.host)
    .env("PORT", backend.port.to_string())
    .env("BACKEND_HOST", &backend.host)
    .env("BACKEND_PORT", backend.port.to_string())
    .spawn()
    .map_err(|error| format!("could not spawn backend process: {error}"))?;

  Ok(child)
}

fn wait_for_backend_health(backend: &BackendConfig, timeout: std::time::Duration) -> Result<(), String> {
  let started_at = std::time::Instant::now();
  while started_at.elapsed() < timeout {
    if is_backend_healthy(backend).is_ok() {
      return Ok(());
    }
    std::thread::sleep(std::time::Duration::from_millis(300));
  }

  Err(format!(
    "timed out waiting for http://{}:{}/healthz",
    backend.host, backend.port
  ))
}

fn is_backend_healthy(backend: &BackendConfig) -> Result<(), String> {
  use std::io::{Read, Write};
  use std::net::{TcpStream, ToSocketAddrs};

  let address = format!("{}:{}", backend.host, backend.port);
  let socket_address = address
    .to_socket_addrs()
    .map_err(|error| format!("could not resolve backend address: {error}"))?
    .next()
    .ok_or_else(|| "backend address did not resolve to a socket".to_string())?;

  let mut stream = TcpStream::connect_timeout(&socket_address, std::time::Duration::from_millis(600))
    .map_err(|error| format!("tcp connection failed: {error}"))?;

  let _ = stream.set_write_timeout(Some(std::time::Duration::from_millis(600)));
  let _ = stream.set_read_timeout(Some(std::time::Duration::from_millis(600)));

  let request = format!(
    "GET /healthz HTTP/1.1\r\nHost: {}\r\nConnection: close\r\n\r\n",
    address
  );

  stream
    .write_all(request.as_bytes())
    .map_err(|error| format!("failed to write health request: {error}"))?;

  let mut response = String::new();
  stream
    .read_to_string(&mut response)
    .map_err(|error| format!("failed to read health response: {error}"))?;

  if response.starts_with("HTTP/1.1 200") || response.starts_with("HTTP/1.0 200") {
    return Ok(());
  }

  Err("health endpoint did not return status 200".to_string())
}

fn shutdown_backend(app: &tauri::AppHandle) {
  if let Some(state) = app.try_state::<BackendProcess>() {
    if let Ok(mut guard) = state.0.lock() {
      if let Some(child) = guard.take() {
        let _ = child.kill();
      }
    }
  }
}
