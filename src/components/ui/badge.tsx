import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-[#4B2E2A] text-[#F7F2EC]",
        secondary: "border-transparent bg-[#7A4A3A] text-[#F7F2EC]",
        accent: "border-transparent bg-[#B98B6A] text-[#4B2E2A]",
        outline: "border-[#B98B6A] text-[#4B2E2A] bg-[#F7F2EC]",
        success: "border-[#5D7A4A]/30 bg-[#5D7A4A]/15 text-[#3B522D]",
        warning: "border-[#B98B6A] bg-[#B98B6A]/25 text-[#4B2E2A]",
        danger: "border-[#8F2D22]/30 bg-[#8F2D22]/15 text-[#8F2D22]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
