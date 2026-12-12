import * as React from "react";
import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-10 w-full rounded-md border border-[#B98B6A] bg-[#F7F2EC] px-3 py-2 text-sm text-[#4B2E2A] placeholder:text-[#7A4A3A]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A4A3A] disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };
