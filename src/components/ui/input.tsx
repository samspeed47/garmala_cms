import * as React from "react";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type = "text", ...props }, ref) => {
    return (
      <input
        type={type}
        className={`flex h-10 w-full rounded-md border border-white/[0.07] bg-input-bg px-3 py-2 text-sm text-white placeholder-txt-muted transition-all duration-200 focus:border-brass focus:shadow-[0_0_8px_rgba(212,175,55,0.15)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${className || ""}`}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => {
    return (
      <textarea
        className={`flex min-h-[80px] w-full rounded-md border border-white/[0.07] bg-input-bg px-3 py-2 text-sm text-white placeholder-txt-muted transition-all duration-200 focus:border-brass focus:shadow-[0_0_8px_rgba(212,175,55,0.15)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${className || ""}`}
        ref={ref}
        {...props}
      />
    );
  }
);
Textarea.displayName = "Textarea";
