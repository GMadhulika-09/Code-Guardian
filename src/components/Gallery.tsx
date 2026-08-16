import { useState, useEffect } from "react";
import { modules as discoveredModules } from "../.generated/mockup-components";

type ModuleMap = Record<string, () => Promise<Record<string, unknown>>>;

function Gallery() {
  const [componentNames, setComponentNames] = useState<string[]>([]);

  useEffect(() => {
    const names = Object.keys(discoveredModules).map((key) => {
      const parts = key.split("/");
      return parts[parts.length - 1].replace(".tsx", "");
    });
    setComponentNames(names);
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-2xl font-bold text-gray-900 mb-6">Component Gallery</h1>
        {componentNames.length === 0 ? (
          <p className="text-gray-500">No components found. Add a .tsx file to src/components/mockups/ to get started.</p>
        ) : (
          <ul className="space-y-2">
            {componentNames.map((name) => (
              <li key={name} className="bg-white p-4 rounded-lg border border-gray-200">
                <a
                  href={`/preview/${name}`}
                  className="text-blue-600 hover:text-blue-800 font-medium"
                >
                  {name}
                </a>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default Gallery;