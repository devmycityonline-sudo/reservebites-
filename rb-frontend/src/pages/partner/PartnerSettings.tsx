import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

const PartnerSettings = () => {
  return (
    <DashboardLayout>
      <div className="space-y-6 max-w-2xl">
        <h1 className="text-2xl font-heading font-bold">Restaurant Settings</h1>

        <Card>
          <CardHeader><CardTitle className="text-base font-heading">Basic Info</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Restaurant Name</Label>
              <Input defaultValue="Spice Garden" />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Input defaultValue="Authentic North Indian & Mughlai cuisine" />
            </div>
            <div className="space-y-2">
              <Label>Cuisine Tags</Label>
              <div className="flex gap-2 flex-wrap">
                {["North Indian", "Mughlai", "Tandoor"].map((t) => (
                  <Badge key={t} variant="secondary">{t}</Badge>
                ))}
                <Button variant="outline" size="sm" className="text-xs">+ Add</Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base font-heading">Operating Hours</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2"><Label>Opens At</Label><Input type="time" defaultValue="11:00" /></div>
              <div className="space-y-2"><Label>Closes At</Label><Input type="time" defaultValue="23:00" /></div>
            </div>
            <div className="flex items-center justify-between">
              <Label>Accept orders outside hours</Label>
              <Switch />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base font-heading">Delivery</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Delivery Radius (km)</Label>
              <Input type="number" defaultValue="5" />
            </div>
            <div className="space-y-2">
              <Label>Minimum Order Value (₹)</Label>
              <Input type="number" defaultValue="200" />
            </div>
            <div className="flex items-center justify-between">
              <Label>Enable delivery</Label>
              <Switch defaultChecked />
            </div>
            <div className="flex items-center justify-between">
              <Label>Enable takeaway</Label>
              <Switch defaultChecked />
            </div>
            <div className="flex items-center justify-between">
              <Label>Enable dine-in reservations</Label>
              <Switch defaultChecked />
            </div>
          </CardContent>
        </Card>

        <Button className="gradient-primary text-primary-foreground font-bold" onClick={() => toast.success("Settings saved!")}>Save Changes</Button>
      </div>
    </DashboardLayout>
  );
};

export default PartnerSettings;
