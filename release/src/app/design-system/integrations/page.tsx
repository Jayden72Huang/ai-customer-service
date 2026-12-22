import IntegrationExample from "@/design-system/integration-example";
import { pageMetadata } from "@/modules/seo/metadata";
export const metadata = pageMetadata({ title: "API 与插件连接组件", privatePage: true });
export default function Page() { return <IntegrationExample />; }
