export default function SiteHeader() {
  return (
    <header className="flex shrink-0 items-center gap-2.5 border-b border-gray-200 bg-white px-4 py-3 sm:px-8">
      <svg
        viewBox="0 0 32 32"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        className="h-7 w-7 shrink-0 text-blue-600"
        aria-hidden="true"
      >
        <circle cx="16" cy="7" r="3.2" />
        <circle cx="8" cy="24" r="3.2" />
        <circle cx="24" cy="24" r="3.2" />
        <path d="M16 10.2V17M8 20.8V17h16v3.8" strokeLinecap="round" />
      </svg>
      <span className="text-base font-semibold tracking-tight text-gray-900">Family Tree</span>
    </header>
  );
}
