import { useState, type RefObject } from "react";
import { Grid2X2, List } from "lucide-react";
import { AdminProductsSkeleton } from "../shared/skeleton";
import type { AdminFilterFacetOption, AdminProductsTableItem } from "./admin-types";
import { AdminProductsFilters } from "./admin-products-filters";
import { AdminProductsTable } from "./admin-products-table";
import { AdminProductsGrid } from "./admin-products-grid";
import "./admin-products-view.css";
import type { ProductStatusAction } from "./product-status-queue";

type SourceLabel = {
  name: string;
};

type Props = {
  tableLoading: boolean;
  initialTableLoading: boolean;
  tableProducts: AdminProductsTableItem[];
  productsReturnHref: string;
  tableTotal: number;
  tableOverallTotal: number;
  productSearch: string;
  setProductSearch: (value: string) => void;
  commitProductSearch: () => void;
  resetProductFilters: () => void;
  productNewOnlyFilter: boolean;
  setProductNewOnlyFilter: (checked: boolean) => void;
  productSourceFilter: string;
  setProductSourceFilter: (value: string) => void;
  productSourceModeFilter: string;
  setProductSourceModeFilter: (value: string) => void;
  productDesignerFilter: string;
  setProductDesignerFilter: (value: string) => void;
  productCatalogFilter: string;
  setProductCatalogFilter: (value: string) => void;
  productSectionFilter: string;
  setProductSectionFilter: (value: string) => void;
  productGenderFilter: string;
  setProductGenderFilter: (value: string) => void;
  productVisibilityFilter: string;
  setProductVisibilityFilter: (value: string) => void;
  productAvailabilityModeFilter: string;
  setProductAvailabilityModeFilter: (value: string) => void;
  productOrderabilityFilter: string;
  setProductOrderabilityFilter: (value: string) => void;
  sourceFacetOptions: AdminFilterFacetOption[];
  productDesigners: AdminFilterFacetOption[];
  productCatalogs: AdminFilterFacetOption[];
  productSections: AdminFilterFacetOption[];
  productGenders: AdminFilterFacetOption[];
  sourceById: Map<number, SourceLabel>;
  tableLoadingMore: boolean;
  productsSentinelRef: RefObject<HTMLDivElement | null>;
  deletingProductId: number | null;
  statusUpdatingProductId: number | null;
  markAllViewedPending: boolean;
  onMarkAllProductsViewed: () => void;
  onDeleteProduct: (productId: number) => Promise<boolean>;
  onUpdateProductStatus: (productId: number, action: ProductStatusAction) => Promise<boolean>;
  onMarkProductViewed: (productId: number) => void;
  onMarkProductAgainViewed: (productId: number) => void;
};

export function AdminProductsTab({
  tableLoading,
  initialTableLoading,
  tableProducts,
  productsReturnHref,
  tableTotal,
  tableOverallTotal,
  productSearch,
  setProductSearch,
  commitProductSearch,
  resetProductFilters,
  productNewOnlyFilter,
  setProductNewOnlyFilter,
  productSourceFilter,
  setProductSourceFilter,
  productSourceModeFilter,
  setProductSourceModeFilter,
  productDesignerFilter,
  setProductDesignerFilter,
  productCatalogFilter,
  setProductCatalogFilter,
  productSectionFilter,
  setProductSectionFilter,
  productGenderFilter,
  setProductGenderFilter,
  productVisibilityFilter,
  setProductVisibilityFilter,
  productAvailabilityModeFilter,
  setProductAvailabilityModeFilter,
  productOrderabilityFilter,
  setProductOrderabilityFilter,
  sourceFacetOptions,
  productDesigners,
  productCatalogs,
  productSections,
  productGenders,
  sourceById,
  tableLoadingMore,
  productsSentinelRef,
  deletingProductId,
  statusUpdatingProductId,
  markAllViewedPending,
  onMarkAllProductsViewed,
  onDeleteProduct,
  onUpdateProductStatus,
  onMarkProductViewed,
  onMarkProductAgainViewed,
}: Props) {
  const [view, setView] = useState<"table" | "grid">(() => {
    try {
      return localStorage.getItem("admin-products-view") === "grid" ? "grid" : "table";
    } catch {
      return "table";
    }
  });
  const selectView = (next: "table" | "grid") => {
    setView(next);
    try {
      localStorage.setItem("admin-products-view", next);
    } catch {
      // Viewing products must work when browser storage is unavailable.
    }
  };
  const ProductsView = view === "grid" ? AdminProductsGrid : AdminProductsTable;
  return (
    <div className="card">
      {initialTableLoading ? (
        <AdminProductsSkeleton>
          {view === "grid" ? <AdminProductsGrid tableLoading tableProducts={[]} productsReturnHref={productsReturnHref} sourceById={sourceById} tableLoadingMore={false} productsSentinelRef={productsSentinelRef} deletingProductId={null} statusUpdatingProductId={null} onDeleteProduct={onDeleteProduct} onUpdateProductStatus={onUpdateProductStatus} onMarkProductViewed={onMarkProductViewed} onMarkProductAgainViewed={onMarkProductAgainViewed} /> : undefined}
        </AdminProductsSkeleton>
      ) : (
        <>
          <div className="admin-products-view-head">
            <h2>{`Все товары (${tableTotal}/${tableOverallTotal})`}</h2>
            <div className="admin-products-view-switch" role="group" aria-label="Вид товаров">
              <button type="button" aria-label="Таблица" title="Таблица" aria-pressed={view === "table"} onClick={() => selectView("table")}><List size={18} aria-hidden="true" /></button>
              <button type="button" aria-label="Сетка" title="Сетка" aria-pressed={view === "grid"} onClick={() => selectView("grid")}><Grid2X2 size={18} aria-hidden="true" /></button>
            </div>
          </div>

          <div className="products-layout">
            <AdminProductsFilters
              productSearch={productSearch}
              setProductSearch={setProductSearch}
              commitProductSearch={commitProductSearch}
              resetProductFilters={resetProductFilters}
              productNewOnlyFilter={productNewOnlyFilter}
              setProductNewOnlyFilter={setProductNewOnlyFilter}
              productSourceFilter={productSourceFilter}
              setProductSourceFilter={setProductSourceFilter}
              productSourceModeFilter={productSourceModeFilter}
              setProductSourceModeFilter={setProductSourceModeFilter}
              productDesignerFilter={productDesignerFilter}
              setProductDesignerFilter={setProductDesignerFilter}
              productCatalogFilter={productCatalogFilter}
              setProductCatalogFilter={setProductCatalogFilter}
              productSectionFilter={productSectionFilter}
              setProductSectionFilter={setProductSectionFilter}
              productGenderFilter={productGenderFilter}
              setProductGenderFilter={setProductGenderFilter}
              productVisibilityFilter={productVisibilityFilter}
              setProductVisibilityFilter={setProductVisibilityFilter}
              productAvailabilityModeFilter={productAvailabilityModeFilter}
              setProductAvailabilityModeFilter={setProductAvailabilityModeFilter}
              productOrderabilityFilter={productOrderabilityFilter}
              setProductOrderabilityFilter={setProductOrderabilityFilter}
              sourceFacetOptions={sourceFacetOptions}
              productDesigners={productDesigners}
              productCatalogs={productCatalogs}
              productSections={productSections}
              productGenders={productGenders}
              markAllViewedPending={markAllViewedPending}
              onMarkAllProductsViewed={onMarkAllProductsViewed}
            />
            <ProductsView
              tableLoading={tableLoading}
              tableProducts={tableProducts}
              productsReturnHref={productsReturnHref}
              sourceById={sourceById}
              tableLoadingMore={tableLoadingMore}
              productsSentinelRef={productsSentinelRef}
              deletingProductId={deletingProductId}
              statusUpdatingProductId={statusUpdatingProductId}
              onDeleteProduct={onDeleteProduct}
              onUpdateProductStatus={onUpdateProductStatus}
              onMarkProductViewed={onMarkProductViewed}
              onMarkProductAgainViewed={onMarkProductAgainViewed}
            />
          </div>
        </>
      )}
    </div>
  );
}
