import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  variant?: "default" | "ghost";
};

export function Button({ children, className = "", variant = "default", ...props }: ButtonProps) {
  const baseClass = "btn";
  const variantClass = variant === "ghost" ? "btn-ghost" : "btn-default";
  return (
    <button className={`${baseClass} ${variantClass} ${className}`.trim()} {...props}>
      {children}
    </button>
  );
}
