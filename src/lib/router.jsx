'use client';

/**
 * ตัวแปลง API ของ react-router-dom -> Next.js App Router
 * ทำให้ component เดิมใช้ Link / useNavigate / useParams / useLocation / useSearchParams
 * ได้เหมือนเดิม โดยเปลี่ยนแค่บรรทัด import
 */
import NextLink from 'next/link';
import {
  useParams as useNextParams,
  usePathname,
  useRouter,
  useSearchParams as useNextSearchParams,
} from 'next/navigation';
import { forwardRef, useCallback, useEffect, useMemo, useState } from 'react';

// react-router มี location.state; Next ไม่มี จึงเก็บไว้ใน sessionStorage ตาม path ปลายทาง
const STATE_PREFIX = 'gameout:navstate:';

function pathOf(to) {
  return String(to).split(/[?#]/)[0];
}

function saveState(to, state) {
  if (typeof window === 'undefined' || typeof to !== 'string') return;
  try {
    const key = STATE_PREFIX + pathOf(to);
    if (state === undefined) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(state));
  } catch {
    // sessionStorage ใช้ไม่ได้ (เช่น private mode) ก็ข้ามไป
  }
}

function readState(pathname) {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(STATE_PREFIX + pathname);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export const Link = forwardRef(function Link({ to, state, replace, onClick, ...rest }, ref) {
  return (
    <NextLink
      ref={ref}
      href={to}
      replace={replace}
      onClick={(e) => {
        saveState(to, state);
        onClick?.(e);
      }}
      {...rest}
    />
  );
});

export function useNavigate() {
  const router = useRouter();
  return useCallback(
    (to, options = {}) => {
      if (typeof to === 'number') {
        if (to < 0) router.back();
        else router.forward();
        return;
      }
      saveState(to, options.state);
      if (options.replace) router.replace(to);
      else router.push(to);
    },
    [router]
  );
}

export function useParams() {
  const params = useNextParams() || {};
  // Next ส่งค่าที่ยัง encode อยู่ ส่วน react-router ถอดรหัสให้แล้ว
  return useMemo(() => {
    const out = {};
    for (const [k, v] of Object.entries(params)) {
      out[k] = Array.isArray(v) ? v.map(decodeURIComponent) : decodeURIComponent(v);
    }
    return out;
  }, [params]);
}

export function useLocation() {
  const pathname = usePathname() || '/';
  const searchParams = useNextSearchParams();
  const search = searchParams?.toString() ? `?${searchParams.toString()}` : '';
  const [clientInfo, setClientInfo] = useState({ hash: '', state: null });

  useEffect(() => {
    setClientInfo({ hash: window.location.hash, state: readState(pathname) });
  }, [pathname, search]);

  return useMemo(
    () => ({ pathname, search, hash: clientInfo.hash, state: clientInfo.state }),
    [pathname, search, clientInfo]
  );
}

export function useSearchParams() {
  const searchParams = useNextSearchParams();
  const router = useRouter();
  const pathname = usePathname() || '/';

  const setSearchParams = useCallback(
    (next, options = {}) => {
      const current = new URLSearchParams(searchParams?.toString() || '');
      const value = typeof next === 'function' ? next(current) : next;
      const params = value instanceof URLSearchParams ? value : new URLSearchParams(value || {});
      const qs = params.toString();
      const url = qs ? `${pathname}?${qs}` : pathname;
      if (options.replace) router.replace(url, { scroll: false });
      else router.push(url, { scroll: false });
    },
    [searchParams, router, pathname]
  );

  return [searchParams, setSearchParams];
}
