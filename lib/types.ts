export type AppSection = "Companies" | "Lists" | "Saved";

export type Company = {
  id: string;
  name: string;
  website: string;
  description: string;
  industry: string;
  stage: string;
  location: string;
  funding: string;
  tags: string[];
  foundedYear: number;
};
