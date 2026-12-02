import { CategoryPage, categoryMetadata, type CategoryRouteProps } from "@/components/CategoryPage";

export const revalidate = 3600;

export const generateMetadata = (props: CategoryRouteProps) => categoryMetadata(props);

export default function Page(props: CategoryRouteProps) {
  return <CategoryPage {...props} />;
}
