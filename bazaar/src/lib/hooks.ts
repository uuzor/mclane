import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useNavigate } from "@tanstack/react-router";
import { cityById, type Shop } from "@/data/catalog";
import { useNav } from "@/lib/stores";

export function useNow(intervalMs = 30000) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

export function useMedia(query: string) {
  const [m, setM] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return m;
}

export function getPosition(timeout = 7000) {
  return new Promise<{ lat: number; lng: number } | null>((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout, maximumAge: 30000 },
    );
  });
}

export function useStartDirections() {
  const navigate = useNavigate();
  const { setOrigin, startRoute } = useNav.getState();
  return async (shop: Shop) => {
    let origin = useNav.getState().origin;
    if (!origin) {
      origin = await getPosition();
      if (!origin) {
        const c = cityById(shop.city);
        origin = { lat: c.lat, lng: c.lng };
        toast("Location is off, so the route starts from the city centre. Use the locate button to fix that.");
      }
      setOrigin(origin);
    }
    startRoute(shop.id);
    void navigate({ to: "/" });
  };
}
