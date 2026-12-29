import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppPage } from "@/components/Apps";
import { appOf } from "@/components/appsList";

type Props = { params: Promise<{ app: string }> };

export async function generateMetadata(props: Props): Promise<Metadata> {
  const app = appOf((await props.params).app);
  return { title: app ? `بسطة | ${app.name.ar}` : "بسطة" };
}

export default async function OneAppPage(props: Props) {
  const app = appOf((await props.params).app);
  if (!app) notFound();
  return <AppPage app={app} />;
}
