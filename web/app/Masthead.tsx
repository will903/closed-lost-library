export default function Masthead({ stamp }: { stamp?: string }) {
  return (
    <header className="mast">
      <div className="topline">
        <div className="brand">
          <svg role="img" aria-label="Logo placeholder" viewBox="0 0 1030 150">
            <rect
              x="10"
              y="15"
              width="120"
              height="120"
              rx="28"
              fill="currentColor"
            />
            <text
              x="170"
              y="112"
              fontSize="106"
              fontFamily="Inter,system-ui,sans-serif"
              fontWeight="800"
              fill="currentColor"
            >
              Logo
            </text>
          </svg>
          <span className="brand-word">Sales intelligence</span>
        </div>
        <span className="snapshot">
          Demo · {stamp ? "Synced " + stamp : "Local only"}
        </span>
      </div>
      <h1>Closed-lost account library</h1>
    </header>
  );
}
