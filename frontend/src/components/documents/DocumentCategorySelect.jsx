const categories = [
  { value: "rfq_document", label: "RFQ Document" },
  { value: "technical_spec", label: "Technical Spec" },
  { value: "drawing", label: "Drawing" },
  { value: "certificate", label: "Certificate" },
  { value: "datasheet", label: "Datasheet" },
  { value: "purchase_order", label: "Purchase Order" },
  { value: "contract", label: "Contract" },
  { value: "photo", label: "Photo" },
  { value: "other", label: "Other" }
];

export function DocumentCategorySelect({ value, onChange }) {
  return (
    <select className="input-ui p-2 text-sm" value={value} onChange={(e) => onChange(e.target.value)}>
      {categories.map((category) => (
        <option key={category.value} value={category.value}>
          {category.label}
        </option>
      ))}
    </select>
  );
}
