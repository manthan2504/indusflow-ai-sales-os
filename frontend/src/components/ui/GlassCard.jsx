"use client";

import { forwardRef } from "react";

function joinClasses(...classes) {
  return classes.filter(Boolean).join(" ");
}

const paddingMap = {
  none: "",
  sm: "p-4",
  md: "p-5 md:p-6",
  lg: "p-6 md:p-7"
};

const radiusMap = {
  md: "rounded-[var(--radius-card)]",
  lg: "rounded-[20px]",
  xl: "rounded-[28px]"
};

const GlassCard = forwardRef(function GlassCard(
  {
    as: Component = "div",
    className = "",
    children,
    elevated = false,
    padding = "md",
    radius = "md",
    hover = false,
    ...props
  },
  ref
) {
  return (
    <Component
      ref={ref}
      className={joinClasses(
        elevated ? "glass glass-elevated" : "glass",
        radiusMap[radius] ?? radiusMap.md,
        paddingMap[padding] ?? paddingMap.md,
        hover ? "transition duration-300 hover:-translate-y-0.5 hover:border-white/20" : "",
        className
      )}
      {...props}
    >
      {children}
    </Component>
  );
});

export default GlassCard;
