export function Attribution({ className = "" }: { className?: string }) {
  return (
    <p className={className}>
      <a href="https://www.coingecko.com/en/api" rel="noreferrer" target="_blank">
        Data by CoinGecko API
      </a>
    </p>
  );
}
