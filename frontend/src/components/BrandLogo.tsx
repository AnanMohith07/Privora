import "../styles/brand-logo.css";

type BrandLogoProps = {
  className?: string;
  markOnly?: boolean;
  tone?: "default" | "light";
};

export default function BrandLogo({ className = "", markOnly = false, tone = "default" }: BrandLogoProps) {
  const source = markOnly
    ? "/assets/privora-mark.png"
    : tone === "light"
      ? "/assets/privora-logo-light.png"
      : "/assets/privora-logo.png";
  const classes = ["privora-logo", markOnly ? "privora-logo--mark" : "", className]
    .filter(Boolean)
    .join(" ");

  return <img className={classes} src={source} alt="Privora" />;
}
