import { useMemo, useState } from "react";
import { Crop } from "lucide-react";
import { toast } from "sonner";

import AdminPanelLayout from "@/components/panel/AdminPanelLayout";
import UploadDropzone from "@/components/panel/UploadDropzone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Calendar } from "@/components/ui/calendar";

const AdminAddOfferBanner = () => {
  const [image, setImage] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [link, setLink] = useState("");
  const [target, setTarget] = useState("");
  const [fromDate, setFromDate] = useState<Date | undefined>(new Date());
  const [toDate, setToDate] = useState<Date | undefined>(new Date());
  const [zoom, setZoom] = useState(100);
  const [xPos, setXPos] = useState(50);
  const [yPos, setYPos] = useState(50);

  const imageUrl = useMemo(() => (image ? URL.createObjectURL(image) : ""), [image]);

  return (
    <AdminPanelLayout>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">Add Offer / Banner</h1>

        <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
          <div className="space-y-4 rounded-2xl bg-white p-4 shadow-sm">
            <UploadDropzone label="Banner image" value={image} onChange={setImage} />

            <div className="rounded-xl border p-3">
              <p className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-gray-800">
                <Crop className="h-4 w-4 text-orange-500" /> Crop tool
              </p>
              <div className="space-y-2">
                <label className="text-xs text-gray-600">Zoom</label>
                <input type="range" min={80} max={150} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full" />
                <label className="text-xs text-gray-600">Position X</label>
                <input type="range" min={0} max={100} value={xPos} onChange={(e) => setXPos(Number(e.target.value))} className="w-full" />
                <label className="text-xs text-gray-600">Position Y</label>
                <input type="range" min={0} max={100} value={yPos} onChange={(e) => setYPos(Number(e.target.value))} className="w-full" />
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" />
              <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Link URL" />
              <Input value={target} onChange={(e) => setTarget(e.target.value)} placeholder="Target page" className="md:col-span-2" />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border">
                <p className="px-3 pt-2 text-xs font-semibold text-gray-600">Start date</p>
                <Calendar mode="single" selected={fromDate} onSelect={setFromDate} className="mx-auto" />
              </div>
              <div className="rounded-xl border">
                <p className="px-3 pt-2 text-xs font-semibold text-gray-600">End date</p>
                <Calendar mode="single" selected={toDate} onSelect={setToDate} className="mx-auto" />
              </div>
            </div>

            <Button
              className="rounded-xl bg-orange-500 text-white hover:bg-orange-600"
              onClick={() => toast.success("Offer/Banner saved")}
            >
              Save Banner
            </Button>
          </div>

          <aside className="rounded-2xl bg-white p-4 shadow-sm">
            <p className="mb-2 text-sm font-semibold text-gray-600">Preview</p>
            <div className="overflow-hidden rounded-xl border bg-gray-100">
              <div className="h-40 overflow-hidden">
                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt="preview"
                    className="h-full w-full object-cover"
                    style={{
                      transform: `scale(${zoom / 100})`,
                      transformOrigin: `${xPos}% ${yPos}%`,
                    }}
                  />
                ) : null}
              </div>
              <div className="p-3">
                <p className="font-semibold text-gray-900">{title || "Banner title"}</p>
                <p className="text-xs text-gray-500">{link || "Link URL"}</p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </AdminPanelLayout>
  );
};

export default AdminAddOfferBanner;
