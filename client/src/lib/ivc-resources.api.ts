import axiosInstance from "@/lib/axios";

export type ConsultantResource = {
  _id: string;
  title: string;
  description: string;
  category: "onboarding" | "compliance" | "sales" | "operations";
  createdAt: string;
};

export const ivcResourcesApi = {
  async list() {
    const { data } = await axiosInstance.get("/consultants/me/resources");
    return data.data as ConsultantResource[];
  },

  async getSignedUrl(id: string) {
    const { data } = await axiosInstance.get(`/consultants/me/resources/${encodeURIComponent(id)}/url`);
    return data.data as { url: string; expiresInSeconds: number };
  },

  async create(input: { title: string; description: string; category: ConsultantResource["category"]; file: File }) {
    const formData = new FormData();
    formData.set("title", input.title);
    formData.set("description", input.description);
    formData.set("category", input.category);
    formData.set("file", input.file);
    const { data } = await axiosInstance.post("/consultants/admin/resources", formData);
    return data.data as ConsultantResource;
  },

  async deactivate(id: string) {
    const { data } = await axiosInstance.delete(`/consultants/admin/resources/${encodeURIComponent(id)}`);
    return data.data as ConsultantResource;
  },
};
