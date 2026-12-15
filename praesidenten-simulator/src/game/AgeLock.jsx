// Hinweis statt einer App, für die die Figur noch zu jung ist (siehe agegate.js)
import React from "react";
import { Card } from "../ui.jsx";
import { sperrText } from "../agegate.js";

export function AgeLock({ min }) {
  return (
    <div className="stack">
      <Card title="Noch zu jung" icon="lock" accent>
        <p className="text-[13px] text-mute" id="app-gesperrt">
          {sperrText(min)}
        </p>
      </Card>
    </div>
  );
}
