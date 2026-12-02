import { NEW_CITY_NOTE } from "@/lib/city-tenure";

/**
 * Cities with fewer than 8 weekly prints. The note is the same sentence
 * on the card, the /cities list, and the city page header.
 */
export function NewCityBadge({ withNote = false }: { withNote?: boolean }) {
  return (
    <span className="inline-flex flex-col items-start gap-1 align-middle">
      <span
        title={NEW_CITY_NOTE}
        className="inline-flex items-center rounded-full bg-mustard/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-ketchup dark:text-mustard"
      >
        New
      </span>
      {withNote ? (
        <span className="max-w-[16rem] text-[11px] font-normal normal-case tracking-normal text-gray-500 dark:text-gray-400">
          {NEW_CITY_NOTE}
        </span>
      ) : null}
    </span>
  );
}
