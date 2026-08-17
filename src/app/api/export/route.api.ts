import ExcelJS from 'exceljs';
import { z } from 'zod';
import {
  corsHeaders,
  failFromUnknown,
  failValidation,
  preflight,
} from '@/lib/api-response';
import { toCsv, type CsvValue } from '@/lib/csv';
import { ASSUMPTION_HEADERS, assumptionRows } from '@/lib/export-assumptions';
import { espColumns, referenceColumns } from '@/lib/export-columns';
import { getProvider } from '@/lib/providers';
import { readingsQuerySchema } from '@/lib/schemas';
import { rangeFromIso, TIME_RANGES } from '@/lib/series';

/**
 * CSV and XLSX of a filtered query.
 *
 * The XLSX carries a second sheet documenting every unit, factor and threshold
 * in force, generated from the same constants the app runs on. An export that
 * loses its assumptions is worthless six months later, which is exactly when
 * the thesis gets written.
 */
export const dynamic = 'force-dynamic';

const exportQuerySchema = readingsQuerySchema.extend({
  dataset: z.enum(['esp', 'reference']).default('esp'),
  format: z.enum(['csv', 'xlsx']).default('csv'),
  /**
   * A named window, resolved server-side.
   *
   * The client used to put a computed `from` instant in the href, which made
   * the link differ between the server render and the client hydration and
   * tripped a hydration mismatch. The server's clock is also the more
   * defensible one for a file that records when it was generated.
   */
  range: z.enum(TIME_RANGES).optional(),
});

function filterDescription(query: {
  from?: string;
  to?: string;
  location?: string;
  limit: number;
}): string {
  const parts = [
    query.location ? `location = ${query.location}` : 'all locations',
    query.from ? `from ${query.from}` : 'no lower bound',
    query.to ? `to ${query.to}` : 'no upper bound',
    `limit ${query.limit}`,
  ];
  return parts.join('; ');
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const parsed = exportQuerySchema.safeParse(
    Object.fromEntries(url.searchParams),
  );

  if (!parsed.success) {
    return failValidation(request, parsed.error);
  }

  const { range, ...rest } = parsed.data;
  const query = {
    ...rest,
    ...(rest.from === undefined && range !== undefined
      ? { from: rangeFromIso(range) }
      : {}),
  };

  const provider = getProvider();
  const exportedAt = new Date().toISOString();
  const stamp = exportedAt.slice(0, 19).replaceAll(':', '-');

  try {
    const isEsp = query.dataset === 'esp';
    const rows = isEsp
      ? await provider.listEspReadings(query)
      : await provider.listReferenceReadings(query);

    const columns = isEsp ? espColumns : referenceColumns;
    const headers = columns.map((c) => c.header);

    // The column getters are typed per dataset; the branch above guarantees the
    // row type matches, and this is the one place the two meet.
    const values: CsvValue[][] = rows.map((row) =>
      columns.map((column) => (column.get as (r: unknown) => CsvValue)(row)),
    );

    const filename = `mrittika-${query.dataset}-${stamp}`;

    if (query.format === 'csv') {
      return new Response(toCsv(headers, values), {
        headers: {
          ...corsHeaders(request),
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}.csv"`,
          'Cache-Control': 'no-store',
        },
      });
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Mrittika';
    workbook.created = new Date(exportedAt);

    const sheet = workbook.addWorksheet(isEsp ? 'Node readings' : 'Reference');
    sheet.addRow(headers);
    sheet.getRow(1).font = { bold: true };
    // Frozen header, so the columns stay identifiable while scrolling a
    // thousand rows.
    sheet.views = [{ state: 'frozen', ySplit: 1 }];

    for (const value of values) {
      // ExcelJS writes null as a blank cell, which is what a missing reading is.
      sheet.addRow(value.map((v) => (v === undefined ? null : v)));
    }

    sheet.columns.forEach((column, index) => {
      const header = headers[index] ?? '';
      column.width = Math.min(32, Math.max(12, header.length + 2));
    });

    const notes = workbook.addWorksheet('Assumptions');
    notes.addRow([...ASSUMPTION_HEADERS]);
    notes.getRow(1).font = { bold: true };
    notes.views = [{ state: 'frozen', ySplit: 1 }];

    for (const row of assumptionRows({
      exportedAt,
      dataset: query.dataset,
      rowCount: rows.length,
      filters: filterDescription(query),
    })) {
      notes.addRow([...row]);
    }

    notes.columns = [
      { width: 20 },
      { width: 34 },
      { width: 22 },
      { width: 80 },
    ];

    const buffer = await workbook.xlsx.writeBuffer();

    return new Response(buffer, {
      headers: {
        ...corsHeaders(request),
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}.xlsx"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return failFromUnknown(request, error);
  }
}

export function OPTIONS(request: Request) {
  return preflight(request);
}
