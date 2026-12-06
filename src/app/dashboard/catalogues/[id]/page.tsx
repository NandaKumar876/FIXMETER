import { CatalogueView } from '@/components/catalogues';
export default async function Page({ params }: { params: Promise<{ id: string }> }) { return <CatalogueView id={(await params).id} />; }
