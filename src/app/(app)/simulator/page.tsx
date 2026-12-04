"use client";
import { PageHeader } from "@/components/shared/page-header";
import { RequireData } from "@/components/shared/require-data";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/misc";
import { ScenarioManager } from "@/components/simulator/scenario-manager";
import { Forecast } from "@/components/simulator/forecast";

export default function SimulatorPage() {
  return (
    <div>
      <PageHeader title="What-If Simulator" description="Save scenarios, compare them side by side, and run grade forecasts. Edit individual scores from any class page." />
      <RequireData>
        <Tabs defaultValue="scenarios">
          <TabsList className="mb-4">
            <TabsTrigger value="scenarios">Scenarios</TabsTrigger>
            <TabsTrigger value="forecast">Grade Forecast</TabsTrigger>
          </TabsList>
          <TabsContent value="scenarios"><ScenarioManager /></TabsContent>
          <TabsContent value="forecast"><Forecast /></TabsContent>
        </Tabs>
      </RequireData>
    </div>
  );
}
