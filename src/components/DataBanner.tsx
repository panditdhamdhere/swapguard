export function DataBanner({ text }: { text: string }) {
  return (
    <p className="status-banner" role="status">
      {text}
    </p>
  );
}
