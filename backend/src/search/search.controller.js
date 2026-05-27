import { pool } from "../config/database.js";
import { sendSuccess } from "../utils/api-response.js";

function clampLimit(value) {
  const n = Number(value ?? 8);
  if (!Number.isFinite(n)) return 8;
  return Math.min(20, Math.max(1, Math.trunc(n)));
}

export function globalSearch(req, res, next) {
  void (async () => {
    const query = String(req.query.q ?? "").trim();
    const limit = clampLimit(req.query.limit);

    if (!query) {
      sendSuccess(res, {
        query,
        results: [],
        groups: {
          companies: [],
          leads: [],
          rfqs: [],
          quotations: [],
          vendors: []
        }
      });
      return;
    }

    const like = `%${query}%`;
    const startsWith = `${query}%`;
    const sql = `
      WITH company_hits AS (
        SELECT
          c.id::text AS id,
          'company'::text AS entity_type,
          c.company_name AS title,
          NULL::text AS subtitle,
          '/companies/' || c.id::text AS href,
          'Company'::text AS group_label,
          1 AS sort_group
        FROM companies c
        WHERE COALESCE(c.is_archived, FALSE) = FALSE
          AND (
            c.company_name ILIKE $1
            OR COALESCE(c.industry, '') ILIKE $1
            OR COALESCE(c.city, '') ILIKE $1
            OR COALESCE(c.email, '') ILIKE $1
          )
        ORDER BY
          CASE WHEN c.company_name ILIKE $2 THEN 0 ELSE 1 END,
          c.company_name ASC
        LIMIT $3
      ),
      lead_hits AS (
        SELECT
          l.id::text AS id,
          'lead'::text AS entity_type,
          l.title AS title,
          CONCAT(COALESCE(c.company_name, 'No company'), ' • ', REPLACE(l.status::text, '_', ' ')) AS subtitle,
          '/leads/' || l.id::text AS href,
          'Lead'::text AS group_label,
          2 AS sort_group
        FROM leads l
        LEFT JOIN companies c ON c.id = l.company_id
        WHERE l.is_archived = FALSE
          AND COALESCE(c.is_archived, FALSE) = FALSE
          AND (
            l.title ILIKE $1
            OR COALESCE(l.contact_name, '') ILIKE $1
            OR COALESCE(c.company_name, '') ILIKE $1
            OR COALESCE(l.status::text, '') ILIKE $1
          )
        ORDER BY
          CASE WHEN l.title ILIKE $2 THEN 0 ELSE 1 END,
          l.created_at DESC
        LIMIT $3
      ),
      rfq_hits AS (
        SELECT
          r.id::text AS id,
          'rfq'::text AS entity_type,
          COALESCE(NULLIF(r.rfq_number, ''), r.title) AS title,
          CONCAT(COALESCE(c.company_name, 'No company'), ' • ', COALESCE(l.title, 'No lead')) AS subtitle,
          '/rfqs/' || r.id::text AS href,
          'RFQ'::text AS group_label,
          3 AS sort_group
        FROM rfqs r
        JOIN leads l ON l.id = r.lead_id
        LEFT JOIN companies c ON c.id = l.company_id
        WHERE r.is_archived = FALSE
          AND l.is_archived = FALSE
          AND COALESCE(c.is_archived, FALSE) = FALSE
          AND (
            COALESCE(r.rfq_number, '') ILIKE $1
            OR COALESCE(r.title, '') ILIKE $1
            OR COALESCE(c.company_name, '') ILIKE $1
            OR COALESCE(l.title, '') ILIKE $1
          )
        ORDER BY
          CASE WHEN COALESCE(r.rfq_number, '') ILIKE $2 OR COALESCE(r.title, '') ILIKE $2 THEN 0 ELSE 1 END,
          r.created_at DESC
        LIMIT $3
      ),
      quotation_hits AS (
        SELECT
          q.id::text AS id,
          'quotation'::text AS entity_type,
          COALESCE(q.quote_number, 'Quotation') AS title,
          CONCAT(COALESCE(c.company_name, 'No company'), ' • ', COALESCE(l.title, 'No lead')) AS subtitle,
          '/quotations/' || q.id::text AS href,
          'Quotation'::text AS group_label,
          4 AS sort_group
        FROM quotations q
        JOIN rfqs r ON r.id = q.rfq_id
        JOIN leads l ON l.id = r.lead_id
        LEFT JOIN companies c ON c.id = l.company_id
        WHERE q.is_archived = FALSE
          AND r.is_archived = FALSE
          AND l.is_archived = FALSE
          AND COALESCE(c.is_archived, FALSE) = FALSE
          AND (
            COALESCE(q.quote_number, '') ILIKE $1
            OR COALESCE(c.company_name, '') ILIKE $1
            OR COALESCE(l.title, '') ILIKE $1
          )
        ORDER BY
          CASE WHEN COALESCE(q.quote_number, '') ILIKE $2 THEN 0 ELSE 1 END,
          q.created_at DESC
        LIMIT $3
      ),
      vendor_hits AS (
        SELECT
          v.id::text AS id,
          'vendor'::text AS entity_type,
          COALESCE(NULLIF(v.display_name, ''), v.vendor_name) AS title,
          CONCAT(
            COALESCE(NULLIF(v.email, ''), 'No email'),
            ' • ',
            COALESCE(NULLIF(v.phone, ''), COALESCE(NULLIF(v.work_phone, ''), COALESCE(NULLIF(v.mobile, ''), 'No phone')))
          ) AS subtitle,
          '/vendors/' || v.id::text AS href,
          'Vendor'::text AS group_label,
          5 AS sort_group
        FROM vendors v
        WHERE COALESCE(v.is_archived, FALSE) = FALSE
          AND (
            v.vendor_name ILIKE $1
            OR COALESCE(v.display_name, '') ILIKE $1
            OR COALESCE(v.email, '') ILIKE $1
            OR COALESCE(v.phone, '') ILIKE $1
            OR COALESCE(v.work_phone, '') ILIKE $1
            OR COALESCE(v.mobile, '') ILIKE $1
          )
        ORDER BY
          CASE WHEN v.vendor_name ILIKE $2 OR COALESCE(v.display_name, '') ILIKE $2 THEN 0 ELSE 1 END,
          v.created_at DESC
        LIMIT $3
      )
      SELECT * FROM company_hits
      UNION ALL
      SELECT * FROM lead_hits
      UNION ALL
      SELECT * FROM rfq_hits
      UNION ALL
      SELECT * FROM quotation_hits
      UNION ALL
      SELECT * FROM vendor_hits
      ORDER BY sort_group ASC, title ASC
    `;

    const { rows } = await pool.query(sql, [like, startsWith, limit]);
    sendSuccess(res, {
      query,
      results: rows,
      groups: {
        companies: rows.filter((item) => item.entity_type === "company"),
        leads: rows.filter((item) => item.entity_type === "lead"),
        rfqs: rows.filter((item) => item.entity_type === "rfq"),
        quotations: rows.filter((item) => item.entity_type === "quotation"),
        vendors: rows.filter((item) => item.entity_type === "vendor")
      }
    });
  })().catch(next);
}
