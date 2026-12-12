import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7A4A3A] disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default: "bg-[#4B2E2A] text-[#F7F2EC] hover:bg-[#3A221F] shadow-sm",
        secondary: "bg-[#7A4A3A] text-[#F7F2EC] hover:bg-[#663C2F] shadow-sm",
        accent: "bg-[#B98B6A] text-[#4B2E2A] hover:bg-[#A67858] font-semibold",
        outline:
          "border border-[#B98B6A] bg-[#F7F2EC] text-[#4B2E2A] hover:bg-[#E9D8C6]",
        ghost: "text-[#4B2E2A] hover:bg-[#E9D8C6]",
        destructive: "bg-[#8F2D22] text-[#F7F2EC] hover:bg-[#73231A]",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-11 rounded-md px-6 text-base",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
