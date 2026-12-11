import { notFound } from "next/navigation";
import { ComponentExamples } from "./component-examples";

export default function KitchenSinkPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return <ComponentExamples />;
}
