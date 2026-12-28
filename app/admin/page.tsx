import { redirect,notFound } from "next/navigation";
import { currentUser,isAdmin } from "@/lib/server/auth";
import { allRecords } from "@/lib/server/data";
import { getAllPageContent } from "@/lib/server/content";
import { Records } from "@/components/content/Records";
import { CmsEditor } from "@/components/admin/CmsEditor";
import { defaultPages } from "@/data/content-pages";
export const metadata={title:"Staff review",robots:{index:false,follow:false}};
export default async function Admin() {
  const user=await currentUser();if(!user)redirect("/login?next=/admin");if(!isAdmin(user))notFound();
  const [{bookings,requests},content]=await Promise.all([allRecords(),getAllPageContent()]);
  return <div className="mx-auto w-full max-w-5xl px-4 py-12"><h1 className="text-3xl font-bold text-buet-red-dark">Staff administration</h1><p className="mt-4 text-neutral-600">Review requests and maintain the public information pages.</p><Records bookings={bookings} requests={requests} admin/><CmsEditor initial={content} defaults={defaultPages}/></div>;
}
