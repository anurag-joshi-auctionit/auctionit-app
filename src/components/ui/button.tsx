import * as React from "react";
import { Link } from "react-router-dom";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/ui/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-all cursor-pointer disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring aria-invalid:ring-destructive aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default:
          "bg-sidebar-accent text-sidebar-accent-foreground hover:bg-sidebar-accent/90",
        destructive:
          "bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive",
        outline:
          "border border-input bg-transparent hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-blue-foreground underline-offset-4 hover:underline p-0!",
      },
      size: {
        default: "h-9 px-3 py-2 has-[>svg]:px-3",
        sm: "h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-3",
        lg: "h-10 rounded-md px-4 has-[>svg]:px-4",
        icon: "size-9!",
        "icon-xs": "size-6!",
        "icon-sm": "size-8!",
        "icon-lg": "size-10!",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    to?: React.ComponentProps<typeof Link>["to"];
    href?: string;
    replace?: boolean;
    loading?: boolean;
    tooltip?: React.ReactNode;
    /** Shown instead of `tooltip` when the button is disabled or loading. */
    disabledTooltip?: React.ReactNode;
    tooltipSide?: React.ComponentProps<typeof TooltipContent>["side"];
    tooltipAlign?: React.ComponentProps<typeof TooltipContent>["align"];
    /** Used for external `href` links (e.g. open PDF in a new tab). */
    target?: React.HTMLAttributeAnchorTarget;
    rel?: string;
  };

function isExternalHref(href: string): boolean {
  return /^(https?:|mailto:|tel:)/i.test(href) || href.startsWith("//");
}

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  to,
  href,
  replace,
  loading,
  disabled,
  tooltip,
  disabledTooltip,
  tooltipSide,
  tooltipAlign,
  target,
  rel,
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size, className }));
  const isDisabled = Boolean(disabled || loading);
  const tooltipContent = isDisabled ? (disabledTooltip ?? tooltip) : tooltip;

  let buttonElement: React.ReactNode;

  if (href != null && href !== "" && isExternalHref(href)) {
    buttonElement = (
      <a
        data-slot="button"
        data-variant={variant}
        data-size={size}
        className={classes}
        href={href}
        target={target}
        rel={rel}
        {...(props as React.ComponentProps<"a">)}
      />
    );
  } else if ((to != null && to !== "") || (href != null && href !== "")) {
    buttonElement = (
      <Link
        data-slot="button"
        data-variant={variant}
        data-size={size}
        className={classes}
        to={(to ?? href)!}
        replace={replace}
        target={target}
        rel={rel}
        {...(props as Omit<React.ComponentProps<typeof Link>, "to">)}
      />
    );
  } else {
    const Comp = asChild ? Slot : "button";

    buttonElement = (
      <Comp
        data-slot="button"
        data-variant={variant}
        data-size={size}
        className={classes}
        disabled={isDisabled}
        {...props}
      />
    );
  }

  if (tooltipContent == null || tooltipContent === "") {
    return buttonElement;
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {isDisabled ? (
          <span
            tabIndex={0}
            className={cn(
              "inline-flex cursor-not-allowed",
              typeof className === "string" &&
                className.split(/\s+/).includes("w-full") &&
                "w-full",
            )}
          >
            {buttonElement}
          </span>
        ) : (
          buttonElement
        )}
      </TooltipTrigger>
      <TooltipContent side={tooltipSide} align={tooltipAlign}>
        {tooltipContent}
      </TooltipContent>
    </Tooltip>
  );
}

export { Button, buttonVariants };
