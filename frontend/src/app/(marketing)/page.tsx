import ScrollStage3D from "@/components/marketing/ScrollStage3D";
import PostScrollSandbox from "@/components/marketing/PostScrollSandbox";
import HowItWorksFlow from "@/components/marketing/HowItWorksFlow";
import FinalCTA from "@/components/marketing/FinalCTA";

export default function MarketingPage() {
  return (
    <div className="bg-[#070708] text-white">
      <ScrollStage3D />
      <PostScrollSandbox />
      <HowItWorksFlow />
      <FinalCTA />
    </div>
  );
}
