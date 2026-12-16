import type { ReactNode } from "react";
import { AdminDedupSkeleton, AdminDesignersSkeleton, AdminPricingSkeleton, AdminProductsSkeleton, AdminSourcesSkeleton, AdminTableSkeleton, AdminTableSkeletonRow, AdminTaxonomySkeleton, AdminWeightSkeleton, ProductPageSkeleton } from "../shared/skeleton";
import { AdminProductsGridSkeletonCard } from "./admin-products-grid";
import { AdminShowcaseProductCardSkeleton } from "./admin-showcase-product-card";
import { ShowcaseDesignersDirectorySkeleton } from "./admin-showcase-designers-page";
import { ManualProductListSkeleton } from "./admin-filters-categories-tab";
import { ProductLookupSkeleton } from "./admin-product-create-modal";
import { PaymentTableSkeletonRows } from "./payments/admin-payments-tab";
import "./admin-dedup-actions.css";
import "./admin-designers-view-toggle.css";
import "./admin-showcase-catalog-page.css";
import "./admin-skeleton-lab.css";

function Example({ title, href, note, children }: { title: string; href: string; note?: string; children: ReactNode }) {
  return <section className="skeleton-lab__example"><header><h2>{title}</h2><a href={href} target="_blank" rel="noreferrer">Открыть страницу ↗</a>{note ? <p>{note}</p> : null}</header><div className="skeleton-lab__preview">{children}</div></section>;
}

export function AdminSkeletonLab() {
  return <main className="container container--admin"><div className="section admin skeleton-lab">
    <h1>Временный стенд скелетонов</h1>
    <p>Это настоящие компоненты загрузки в непрерывном режиме. Ссылки открывают соответствующие разделы; если указан режим, его нужно выбрать на странице.</p>
    <Example title="Все товары — таблица: первая загрузка" href="/control/products" note="Выберите вид «Таблица»."><AdminProductsSkeleton /></Example>
    <Example title="Все товары — таблица: подгрузка" href="/control/products" note="Строки внизу таблицы."><div className="table-wrap"><table className="products-table"><tbody>{Array.from({ length: 3 }, (_, i) => <AdminTableSkeletonRow key={i} cols={8} portraitThumbs />)}</tbody></table></div></Example>
    <Example title="Все товары — карточки" href="/control/products" note="Выберите вид «Сетка»."><div className="admin-products-grid">{Array.from({ length: 8 }, (_, i) => <AdminProductsGridSkeletonCard key={i} index={i} />)}</div></Example>
    <Example title="Дедубликация — возможные дубликаты" href="/control/dedup"><div className="dedup-list"><AdminDedupSkeleton rows={2} /></div></Example>
    <Example title="Дедубликация — решения" href="/control/dedup" note="Откройте подвкладку «Решения»."><div className="dedup-list"><AdminDedupSkeleton rows={3} variant="decisions" /></div></Example>
    <Example title="Дизайнеры — бренды-источники" href="/control/designers"><div className="designers-list"><AdminDesignersSkeleton rows={3} mode="sources" /></div></Example>
    <Example title="Дизайнеры — дизайнеры каталога" href="/control/designers" note="Переключите на дизайнеров каталога."><div className="designers-list"><AdminDesignersSkeleton rows={3} mode="designers" /></div></Example>
    <Example title="Источники" href="/control/sources"><AdminSourcesSkeleton rows={3} /></Example>
    <Example title="Структура витрины" href="/control/showcase-structure"><AdminTaxonomySkeleton /></Example>
    <Example title="Структура витрины — поиск товара вручную" href="/control/showcase-structure" note="Поиск товара внутри настроек категории или каталога."><ManualProductListSkeleton rows={2} /></Example>
    <Example title="Ценообразование" href="/control/pricing"><AdminPricingSkeleton /></Example>
    <Example title="Вес" href="/control/weight"><AdminWeightSkeleton /></Example>
    <Example title="Платежи — таблица" href="/control/payments"><div className="payments"><div className="payments-table-scroll"><table className="payments-table"><thead><tr>{["Номер", "Название", "Имя клиента", "E-mail / телефон", "Сумма", "Статус", "Ссылка активна", "Действия"].map((name) => <th key={name}>{name}</th>)}</tr></thead><tbody><PaymentTableSkeletonRows /></tbody></table></div></div></Example>
    <Example title="Создание товара — поиск по ссылке" href="/control/products" note="Откройте создание товара и введите ссылку источника."><ProductLookupSkeleton /></Example>
    <Example title="Каталог админки — карточки" href="/catalog"><div className="showcase-catalog-products__grid">{Array.from({ length: 8 }, (_, i) => <AdminShowcaseProductCardSkeleton key={i} index={i} />)}</div></Example>
    <Example title="Каталог админки — список дизайнеров" href="/designers"><div className="designers-page"><div className="designers-page__alphabet-card"><div className="designers-page__alphabet">{Array.from({ length: 27 }, (_, i) => <span key={i} className="designers-page__alphabet-btn designers-page__alphabet-skeleton" />)}</div></div><div className="designers-page__directory-card"><ShowcaseDesignersDirectorySkeleton /></div></div></Example>
    <Example title="Страница товара" href="/control/products" note="Откройте любой товар."><ProductPageSkeleton /></Example>
    <Example title="Все товары — отдельная таблица загрузки" href="/control/products" note="Используется при обновлении таблицы."><AdminTableSkeleton rows={4} cols={8} portraitThumbs /></Example>
  </div></main>;
}
