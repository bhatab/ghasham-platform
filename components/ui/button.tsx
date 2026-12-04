"use client";

import * as React from "react";
import { useFormStatus } from "react-dom";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";

import StableButtonContent from "@/components/ui/StableButtonContent";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg cursor-pointer border bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        solid: "border-transparent text-white",
        secondary: "border-transparent",
        outline:
          "bg-background hover:bg-muted dark:bg-transparent dark:hover:bg-input/30",
        ghost: "border-transparent hover:bg-muted dark:hover:bg-muted/50",
        link: "border-transparent underline-offset-4 hover:underline bg-transparent",
      },
      color: {
        default: "",
        brand: "",
        "brand-secondary": "",
        physics: "",
        chemistry: "",
        math: "",
        biology: "",
        destructive: "",
      },
      size: {
        default:
          "h-9 gap-1.5 px-3 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5",
        xs: "h-6 gap-1 px-2.5 text-xs has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1 px-3 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        lg: "h-10 gap-1.5 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        icon: "size-9",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    compoundVariants: [
      {
        variant: "solid",
        color: "default",
        className: "bg-primary text-primary-foreground hover:bg-brand-hover",
      },
      {
        variant: "solid",
        color: "brand",
        className: "bg-brand hover:bg-brand-hover active:bg-brand-strong",
      },
      {
        variant: "solid",
        color: "brand-secondary",
        className: "bg-brand-secondary hover:bg-brand-secondary-hover",
      },
      {
        variant: "solid",
        color: "physics",
        className: "bg-physics hover:bg-physics-hover active:bg-physics-strong",
      },
      {
        variant: "solid",
        color: "chemistry",
        className:
          "bg-chemistry hover:bg-chemistry-hover active:bg-chemistry-strong",
      },
      {
        variant: "solid",
        color: "math",
        className: "bg-math hover:bg-math-hover active:bg-math-strong",
      },
      {
        variant: "solid",
        color: "biology",
        className: "bg-biology hover:bg-biology-hover active:bg-biology-strong",
      },
      {
        variant: "solid",
        color: "destructive",
        className: "bg-destructive text-white hover:bg-destructive/90",
      },
      {
        variant: "secondary",
        color: "default",
        className:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
      },
      {
        variant: "secondary",
        color: "brand",
        className:
          "bg-brand-light text-brand hover:bg-brand-muted/50 dark:bg-brand/20 dark:text-brand-light",
      },
      {
        variant: "secondary",
        color: "brand-secondary",
        className:
          "bg-brand-secondary-light text-brand-secondary hover:bg-brand-secondary/20 dark:bg-brand-secondary/20",
      },
      {
        variant: "secondary",
        color: "physics",
        className:
          "bg-physics-light text-physics hover:bg-physics/20 dark:bg-physics/20 dark:text-physics-light",
      },
      {
        variant: "secondary",
        color: "chemistry",
        className:
          "bg-chemistry-light text-chemistry hover:bg-chemistry/20 dark:bg-chemistry/20 dark:text-chemistry-light",
      },
      {
        variant: "secondary",
        color: "math",
        className:
          "bg-math-light text-math hover:bg-math/20 dark:bg-math/20 dark:text-math-light",
      },
      {
        variant: "secondary",
        color: "biology",
        className:
          "bg-biology-light text-biology hover:bg-biology/20 dark:bg-biology/20 dark:text-biology-light",
      },
      {
        variant: "secondary",
        color: "destructive",
        className: "bg-destructive/10 text-destructive hover:bg-destructive/20",
      },
      {
        variant: "outline",
        color: "default",
        className: "border-border text-foreground hover:text-foreground",
      },
      {
        variant: "outline",
        color: "brand",
        className:
          "border-brand text-brand hover:bg-brand-light dark:hover:bg-brand/10",
      },
      {
        variant: "outline",
        color: "brand-secondary",
        className:
          "border-brand-secondary text-brand-secondary hover:bg-brand-secondary-light dark:hover:bg-brand-secondary/10",
      },
      {
        variant: "outline",
        color: "physics",
        className:
          "border-physics text-physics hover:bg-physics-light dark:hover:bg-physics/10",
      },
      {
        variant: "outline",
        color: "chemistry",
        className:
          "border-chemistry text-chemistry hover:bg-chemistry-light dark:hover:bg-chemistry/10",
      },
      {
        variant: "outline",
        color: "math",
        className:
          "border-math text-math hover:bg-math-light dark:hover:bg-math/10",
      },
      {
        variant: "outline",
        color: "biology",
        className:
          "border-biology text-biology hover:bg-biology-light dark:hover:bg-biology/10",
      },
      {
        variant: "outline",
        color: "destructive",
        className:
          "border-destructive text-destructive hover:bg-destructive/10",
      },
      { variant: "ghost", color: "default", className: "text-foreground" },
      {
        variant: "ghost",
        color: "brand",
        className: "text-brand hover:bg-brand-light dark:hover:bg-brand/10",
      },
      {
        variant: "ghost",
        color: "brand-secondary",
        className:
          "text-brand-secondary hover:bg-brand-secondary-light dark:hover:bg-brand-secondary/10",
      },
      {
        variant: "ghost",
        color: "physics",
        className:
          "text-physics hover:bg-physics-light dark:hover:bg-physics/10",
      },
      {
        variant: "ghost",
        color: "chemistry",
        className:
          "text-chemistry hover:bg-chemistry-light dark:hover:bg-chemistry/10",
      },
      {
        variant: "ghost",
        color: "math",
        className: "text-math hover:bg-math-light dark:hover:bg-math/10",
      },
      {
        variant: "ghost",
        color: "biology",
        className:
          "text-biology hover:bg-biology-light dark:hover:bg-biology/10",
      },
      {
        variant: "ghost",
        color: "destructive",
        className: "text-destructive hover:bg-destructive/10",
      },
      { variant: "link", color: "default", className: "text-primary" },
      { variant: "link", color: "brand", className: "text-brand" },
      {
        variant: "link",
        color: "brand-secondary",
        className: "text-brand-secondary",
      },
      { variant: "link", color: "physics", className: "text-physics" },
      { variant: "link", color: "chemistry", className: "text-chemistry" },
      { variant: "link", color: "math", className: "text-math" },
      { variant: "link", color: "biology", className: "text-biology" },
      { variant: "link", color: "destructive", className: "text-destructive" },
    ],
    defaultVariants: {
      variant: "solid",
      color: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "solid",
  color = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";
  const { pending } = useFormStatus();
  const isPending = pending && !asChild;

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-color={color}
      data-size={size}
      className={cn(buttonVariants({ variant, color, size, className }))}
      {...props}
      disabled={isPending || props.disabled}
    >
      {asChild ? props.children : <StableButtonContent loading={isPending}>{props.children}</StableButtonContent>}
    </Comp>
  );
}

export { Button, buttonVariants };
