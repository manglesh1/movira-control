import PageLayout from "../../layouts/PageLayout";
import { apiMessage, formatDay } from "../../features/payrollRules/payrollRulesApi";
import { useGetProductTypesQuery, useSaveProductTypeMutation } from "../../features/productTypes/productTypesApi";

// movira-control → Product types: settings a product type gives its products
// in every park. aeroSportsAdmin docs/ref-ticket-day-prices.md.

const breadcrumb = [{ label: "Movira Control", link: "/movira-control/parks" }, { label: "Product types" }];
const cell = "px-3 py-3 align-middle";

export default function ProductTypes() {
  const { data, isLoading, isError, error, refetch } = useGetProductTypesQuery();
  const [save, saving] = useSaveProductTypeMutation();

  return (
    <PageLayout heading="Product types" sectionKicker="Platform configuration" breadcrumb={breadcrumb}>
      <div className="grid gap-4">
        <p className="rounded-xl border border-(--stroke-soft) bg-(--surface-panel) px-4 py-3 text-sm text-(--text-base)">
          Day prices let a park set a different ticket price by day, hours or holiday. Turning them on for a product type shows the option on those products in every park. No price changes until a park adds one.
        </p>
        {isLoading && <p>Loading product types…</p>}
        {isError && <p role="alert" className="text-(--brand-danger)">{apiMessage(error)} <button type="button" className="underline" onClick={refetch}>Try again</button></p>}
        {saving.isError && <p role="alert" className="text-(--brand-danger)">{apiMessage(saving.error)}</p>}
        {data && (
          <div className="overflow-x-auto rounded-xl border border-(--stroke-soft) bg-(--surface-panel)">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="text-xs uppercase text-(--text-muted)">
                <tr><th className={cell}>Product type</th><th className={cell}>Day prices</th><th className={cell}>Products using them</th><th className={cell}>Last changed</th></tr>
              </thead>
              <tbody>
                {data.types.map((type) => (
                  <tr key={type.typeId} className="border-t border-(--stroke-soft)">
                    <td className={`${cell} font-bold`}>{type.displayName}</td>
                    <td className={cell}>
                      <label className="inline-flex min-h-10 items-center gap-2">
                        <input
                          type="checkbox"
                          role="switch"
                          className="h-5 w-5 accent-(--brand-primary)"
                          aria-label={`Day prices for ${type.displayName}`}
                          checked={type.variablePricing}
                          disabled={!data.canManage || saving.isLoading}
                          onChange={(event) => save({ typeId: type.typeId, variablePricing: event.target.checked })}
                        />
                        {type.variablePricing ? "On" : "Off"}
                      </label>
                    </td>
                    <td className={cell}>{type.productsWithDayPrices}</td>
                    <td className={cell}>{type.changedAt ? `${formatDay(type.changedAt)}${type.changedByName ? ` by ${type.changedByName}` : ""}` : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </PageLayout>
  );
}
