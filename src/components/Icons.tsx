type Props = { name: "home" | "puzzle" | "timer" | "book" | "more" | "check" };

export function Icon({ name }: Props) {
  const common = {
    viewBox: "0 0 24 24",
    width: 22,
    height: 22,
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (name === "home") {
    return (
      <svg {...common}>
        <path d="M4 11.5 12 4l8 7.5" />
        <path d="M7 10.5V20h10v-9.5" />
      </svg>
    );
  }
  if (name === "puzzle") {
    return (
      <svg {...common}>
        <path d="M8 4h3a2 2 0 1 1 0 4h1v2h2a2 2 0 1 1 4 0v3h-3a2 2 0 1 0 0 4h-1v-2H9a2 2 0 1 1-4 0V8h3V6a2 2 0 0 1 0-2z" />
      </svg>
    );
  }
  if (name === "timer") {
    return (
      <svg {...common}>
        <circle cx="12" cy="13" r="7" />
        <path d="M12 13V9.5M9 3h6M12 6V4" />
      </svg>
    );
  }
  if (name === "book") {
    return (
      <svg {...common}>
        <path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v16H7.5A2.5 2.5 0 0 0 5 21.5z" />
        <path d="M5 5.5A2.5 2.5 0 0 1 7.5 8H19" />
      </svg>
    );
  }
  if (name === "check") {
    return (
      <svg {...common} width={18} height={18}>
        <path d="M5 12.5 9.2 16 19 7" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="6" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="18" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}
