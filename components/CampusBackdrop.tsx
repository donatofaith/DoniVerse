import Image from "next/image";

export default function CampusBackdrop({ className = "" }: { className?: string }) {
  return (
    <div
      className={`pointer-events-none fixed inset-0 overflow-hidden ${className}`}
      aria-hidden="true"
    >
      <Image
        src="/campus-backdrop.webp"
        alt=""
        fill
        priority
        sizes="100vw"
        className="object-cover object-center"
      />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(238,246,240,0.78)_0%,rgba(231,241,234,0.9)_44%,rgba(230,239,232,0.97)_100%)] dark:bg-[linear-gradient(180deg,rgba(7,16,11,0.66)_0%,rgba(7,16,11,0.8)_48%,rgba(7,16,11,0.94)_100%)]" />
    </div>
  );
}
