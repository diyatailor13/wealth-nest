export default function WealthNestLogo({ dark = false }) {
  const strokeColor = dark ? '#0F5C4D' : '#FFFFFF';
  const textColor = dark ? 'text-ink' : 'text-white';

  return (
    <div className="inline-flex items-center gap-2.5">
      <svg
        width="28"
        height="24"
        viewBox="0 0 28 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <circle cx="14" cy="7" r="4" fill="#F0B45A" />
        <path
          d="M4 12C4 17.5228 8.47715 21.5 14 21.5C19.5228 21.5 24 17.5228 24 12"
          stroke={strokeColor}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M7.5 12C7.5 15.5 10.4101 18 14 18C17.5899 18 20.5 15.5 20.5 12"
          stroke={strokeColor}
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.7"
        />
      </svg>
      <span className={`font-display text-lg font-semibold tracking-tight ${textColor}`}>
        Wealth Nest
      </span>
    </div>
  );
}
