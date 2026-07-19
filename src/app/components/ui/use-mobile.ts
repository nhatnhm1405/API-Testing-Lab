import * as React from "react";

const MOBILE_BREAKPOINT = 768;

function viewportWidth() {
  const htmlWidth = document.documentElement.clientWidth;
  const visualWidth = window.visualViewport?.width;
  return Math.min(window.innerWidth, htmlWidth || window.innerWidth, visualWidth || window.innerWidth);
}

export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(
    undefined,
  );

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`);
    const onChange = () => {
      setIsMobile(viewportWidth() < MOBILE_BREAKPOINT);
    };
    mql.addEventListener("change", onChange);
    window.addEventListener("resize", onChange);
    window.visualViewport?.addEventListener("resize", onChange);
    onChange();
    return () => {
      mql.removeEventListener("change", onChange);
      window.removeEventListener("resize", onChange);
      window.visualViewport?.removeEventListener("resize", onChange);
    };
  }, []);

  return !!isMobile;
}
