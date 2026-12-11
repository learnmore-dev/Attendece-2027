export function IconDashboard({ active }) {
  const c = active ? '#fff' : '#64748b';
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="3" y="3" width="8" height="8" rx="2" stroke={c} strokeWidth="2" />
      <rect x="13" y="3" width="8" height="5" rx="2" stroke={c} strokeWidth="2" />
      <rect x="13" y="10" width="8" height="11" rx="2" stroke={c} strokeWidth="2" />
      <rect x="3" y="13" width="8" height="8" rx="2" stroke={c} strokeWidth="2" />
    </svg>
  );
}

export function IconUsers({ active }) {
  const c = active ? '#fff' : '#64748b';
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="9" cy="8" r="3" stroke={c} strokeWidth="2" />
      <path d="M4 19c0-3 2.5-5 5-5s5 2 5 5" stroke={c} strokeWidth="2" strokeLinecap="round" />
      <circle cx="17" cy="9" r="2.5" stroke={c} strokeWidth="2" />
      <path d="M14 19c.3-2 1.8-3.5 4-3.5" stroke={c} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function IconCheck({ active }) {
  const c = active ? '#fff' : '#64748b';
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="4" y="4" width="16" height="16" rx="3" stroke={c} strokeWidth="2" />
      <path d="M8 12l2.5 2.5L16 9" stroke={c} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconLeave({ active }) {
  const c = active ? '#fff' : '#64748b';
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="8" stroke={c} strokeWidth="2" />
      <path d="M12 8v8M8 12h8" stroke={c} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function IconList({ active }) {
  const c = active ? '#fff' : '#64748b';
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M8 6h12M8 12h12M8 18h12" stroke={c} strokeWidth="2" strokeLinecap="round" />
      <circle cx="4" cy="6" r="1" fill={c} />
      <circle cx="4" cy="12" r="1" fill={c} />
      <circle cx="4" cy="18" r="1" fill={c} />
    </svg>
  );
}

export function IconStar({ active }) {
  const c = active ? '#fff' : '#64748b';
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 4l2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 9.2l5-.7L12 4z"
        stroke={c}
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconReport({ active }) {
  const c = active ? '#fff' : '#64748b';
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect x="5" y="3" width="14" height="18" rx="2" stroke={c} strokeWidth="2" />
      <path d="M9 8h6M9 12h6M9 16h4" stroke={c} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function IconLogout() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M10 17l5-5-5-5M15 12H4" stroke="#c90000" strokeWidth="2" strokeLinecap="round" />
      <path d="M4 4h6a2 2 0 012 2v12a2 2 0 01-2 2H4" stroke="#c90000" strokeWidth="2" />
    </svg>
  );
}

const map = {
  '/': IconDashboard,
  '/employees': IconUsers,
  '/attendance': IconCheck,
  '/leaves': IconLeave,
  '/leave-types': IconList,
  '/holidays': IconStar,
  '/reports': IconReport,
};

export function SidebarIcon({ to, active }) {
  const Cmp = map[to] || IconList;
  return <Cmp active={active} />;
}