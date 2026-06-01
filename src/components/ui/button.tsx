import * as React from "react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "outline" | "ghost" | "danger" | "glass";
  size?: "default" | "sm" | "lg" | "icon";
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", loading, children, ...props }, ref) => {
    // Styling base
    const baseStyle = "inline-flex items-center justify-center rounded-md text-sm font-medium tracking-wide transition-all duration-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-brass disabled:pointer-events-none disabled:opacity-40 cursor-pointer active:scale-97";
    
    // Style variants
    const variants = {
      default: "bg-brass text-background font-semibold hover:bg-brass-hover hover:shadow-[0_0_15px_rgba(212,175,55,0.4)]",
      outline: "border border-brass-muted bg-transparent text-brass hover:bg-brass hover:text-background hover:shadow-[0_0_12px_rgba(212,175,55,0.2)]",
      ghost: "text-txt-secondary hover:bg-white/[0.04] hover:text-white",
      danger: "bg-error/20 border border-error/30 text-error hover:bg-error/35 hover:shadow-[0_0_12px_rgba(244,63,94,0.15)]",
      glass: "bg-white/[0.03] border border-white/[0.06] text-white hover:bg-white/[0.07] hover:border-brass-muted"
    };

    // Size variants
    const sizes = {
      default: "h-10 px-5 py-2",
      sm: "h-8 px-3 rounded text-xs",
      lg: "h-12 px-8 rounded-md text-base",
      icon: "size-10 rounded-full"
    };

    return (
      <button
        ref={ref}
        disabled={loading || props.disabled}
        className={`${baseStyle} ${variants[variant]} ${sizes[size]} ${className || ""}`}
        {...props}
      >
        {loading && (
          <svg
            className="animate-spin -ml-1 mr-2 size-4 text-current"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
            />
          </svg>
        )}
        {children}
      </button>
    );
  }
);
Button.displayName = "Button";
