import React, { useState } from "react";
import { Input } from "../ui/react/Input";
import { QuantityStepper } from "../ui/react/QuantityStepper";
import { CategoryPill } from "../ui/react/CategoryPill";
import { Swatch } from "../ui/react/Swatch";
import { ProportionalSwatch } from "../ui/react/ProportionalSwatch";
import { SizePill } from "../ui/react/SizePill";

const SIZE_OPTIONS = ["7", "7.5", "8", "8.5", "9", "9.5", "10", "10.5", "11", "12"];
const CATEGORIES = ["All", "Running", "Basketball", "Skate", "Training", "Lifestyle"];

const SWATCHES = [
  { name: "White", color: "#FFFFFF", bordered: true },
  { name: "Black", color: "#111111", bordered: false },
  { name: "Red", color: "#E10600", bordered: false },
  { name: "Navy", color: "#1E3A5F", bordered: false },
  { name: "Olive", color: "#3F4E2C", bordered: false },
];

export function InteractiveInputFields() {
  const [search, setSearch] = useState("");
  const [size, setSize] = useState("");
  const [qty, setQty] = useState(1);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <div className="ds-stack-12">
      <Input
        variant="search"
        placeholder="Search products..."
        value={search}
        onChange={setSearch}
      />
      <div className="ds-inline-row">
        <Input
          variant="select"
          placeholder="Size"
          options={SIZE_OPTIONS}
          value={size}
          onChange={setSize}
          className="flex-1"
        />
        <QuantityStepper value={qty} onChange={setQty} />
      </div>
      <Input
        variant="text"
        placeholder="Email address"
        value={email}
        onChange={setEmail}
      />
      <Input
        variant="password"
        placeholder="Password"
        value={password}
        onChange={setPassword}
      />
    </div>
  );
}

export function InteractiveCategoryPills() {
  const [active, setActive] = useState("All");

  return (
    <div className="ds-cat-row">
      {CATEGORIES.map((cat) => (
        <CategoryPill
          key={cat}
          label={cat}
          active={active === cat}
          onClick={() => setActive(cat)}
        />
      ))}
    </div>
  );
}

export interface ThumbnailView {
  label: string;
  src: string;
  alt: string;
}

export function InteractiveThumbnails({ views }: { views: ThumbnailView[] }) {
  const [activeLabel, setActiveLabel] = useState(views[0]?.label ?? "Side");

  return (
    <div className="ds-thumbs-grid">
      {views.map((view) => {
        const isActive = view.label === activeLabel;
        return (
          <button
            key={view.label}
            type="button"
            aria-pressed={isActive}
            onClick={() => setActiveLabel(view.label)}
            className={`kix-thumb-item ${isActive ? "kix-thumb-item--active" : ""}`.trim()}
          >
            <div className="kix-thumb-box">
              <img src={view.src} alt={view.alt} />
            </div>
            <span className="kix-thumb-label">{view.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function InteractiveSelectors() {
  const [selectedColor, setSelectedColor] = useState("Red");
  const [selectedSize, setSelectedSize] = useState("8");

  return (
    <div>
      <div className="ds-color-swatches-row">
        {SWATCHES.map((swatch) => (
          <Swatch
            key={swatch.name}
            color={swatch.color}
            label={swatch.name}
            bordered={swatch.bordered}
            selected={selectedColor === swatch.name}
            onClick={() => setSelectedColor(swatch.name)}
          />
        ))}
        <ProportionalSwatch
          slices={[
            { color: "#111111", ratio: 0.42 },
            { color: "#E10600", ratio: 0.34 },
            { color: "#FFFFFF", ratio: 0.24 },
          ]}
          label="Custom design swatch"
          selected={selectedColor === "Custom"}
          onClick={() => setSelectedColor("Custom")}
        />
      </div>

      <p className="mt-4 mb-2 text-[13px] font-semibold text-[#111111]">Size</p>

      <div className="ds-sizes-grid">
        {SIZE_OPTIONS.map((sz) => (
          <SizePill
            key={sz}
            sizeLabel={sz}
            selected={selectedSize === sz}
            onClick={() => setSelectedSize(sz)}
          />
        ))}
      </div>
    </div>
  );
}
