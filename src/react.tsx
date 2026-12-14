"use client";

import { useEffect, useRef } from "react";
import { createSnowfall, type Snowfall as SnowfallInstance, type SnowfallOptions } from "./index.js";

export type SnowfallProps = SnowfallOptions & {
  paused?: boolean;
  onReady?: (snowfall: SnowfallInstance) => void;
};

const LIVE_KEYS = new Set(["ticker", "scroll", "onReady", "paused"]);

const optionsKey = (props: SnowfallProps) =>
  JSON.stringify(props, (key, value) => (LIVE_KEYS.has(key) ? undefined : value));

export function Snowfall(props: SnowfallProps) {
  const latest = useRef(props);
  const instance = useRef<SnowfallInstance | null>(null);
  const key = optionsKey(props);

  useEffect(() => {
    latest.current = props;
  });

  useEffect(() => {
    const { paused, onReady, ...options } = latest.current;
    const snowfall = createSnowfall(options);
    instance.current = snowfall;
    if (paused) snowfall.pause();
    onReady?.(snowfall);
    return () => {
      snowfall.destroy();
      instance.current = null;
    };
  }, [key]);

  useEffect(() => {
    if (props.paused) instance.current?.pause();
    else instance.current?.resume();
  }, [props.paused]);

  return null;
}

export default Snowfall;
