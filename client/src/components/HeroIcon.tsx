interface HeroIconProps {
  svg: string;
  className?: string;
  title?: string;
}

export default function HeroIcon({ svg, className, title }: HeroIconProps) {
  return (
    <span
      className={
        `inline-flex items-center justify-center text-current [&>svg]:h-full [&>svg]:w-full [&>svg]:stroke-current ${className ?? ''}`.trim()
      }
      title={title}
      aria-hidden={title ? undefined : true}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
