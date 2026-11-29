interface Props {
  className?: string;
}

const OsmAttribution = ({ className = "" }: Props) => (
  <p className={`text-[10px] text-muted-foreground font-body ${className}`}>
    Map &amp; place data{" "}
    <a
      href="https://www.openstreetmap.org/copyright"
      target="_blank"
      rel="noopener noreferrer"
      className="underline hover:text-foreground"
    >
      © OpenStreetMap contributors
    </a>
  </p>
);

export default OsmAttribution;