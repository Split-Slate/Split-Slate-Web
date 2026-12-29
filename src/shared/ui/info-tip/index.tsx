import { Info } from "lucide-react";
import type { KeyboardEvent, ReactNode } from "react";
import { useEffect, useId, useRef, useState } from "react";

import Icon from "@/shared/ui/icon";

interface PropsType {
  label: string;
  children: ReactNode;
}

// The tooltip spans the nearest positioned ancestor, so it stays inside scrolling panels.
const InfoTip = ({ label, children }: PropsType) => {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tooltipId = useId();

  useEffect(() => {
    if (!open) return;
    const handleOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !buttonRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handleOutsidePointer);
    return () => document.removeEventListener("pointerdown", handleOutsidePointer);
  }, [open]);

  const handleToggle = () => setOpen((current) => !current);
  const handleClose = () => setOpen(false);
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "Escape" || !open) return;
    // Close only the tooltip, not a dialog that contains it.
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onClick={handleToggle}
        onBlur={handleClose}
        onKeyDown={handleKeyDown}
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--brand-ink)]"
      >
        <Icon icon={Info} size={17} />
      </button>
      {open && (
        <span id={tooltipId} role="tooltip" className="info-tip">
          {children}
        </span>
      )}
    </>
  );
};

export default InfoTip;
