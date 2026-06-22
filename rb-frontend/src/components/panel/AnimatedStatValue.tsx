import { useEffect, useState } from "react";

const AnimatedStatValue = ({ value, prefix = "", suffix = "" }: { value: number; prefix?: string; suffix?: string }) => {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const frames = 24;
    const step = value / frames;
    let current = 0;
    const id = window.setInterval(() => {
      current += 1;
      setDisplay(Math.min(value, Math.round(current * step)));
      if (current >= frames) {
        window.clearInterval(id);
      }
    }, 20);

    return () => window.clearInterval(id);
  }, [value]);

  return (
    <span>
      {prefix}
      {display.toLocaleString()}
      {suffix}
    </span>
  );
};

export default AnimatedStatValue;
