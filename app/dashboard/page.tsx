import { redirect } from "next/navigation";
import Link from "next/link";
import { currentUser,isAdmin } from "@/lib/server/auth";
import { userRecords } from "@/lib/server/data";
import { Records } from "@/components/content/Records";
import { SignOut } from "@/components/forms/RecordActions";
export const metadata={title:"Member dashboard",robots:{index:false,follow:false}};
export default async function Dashboard() {
  const user=await currentUser();if(!user)redirect("/login?next=/dashboard");
  const {bookings,requests}=await userRecords(user.id);
  return <div className="mx-auto w-full max-w-5xl px-4 py-12"><div className="flex flex-wrap justify-between gap-5"><div><h1 className="text-3xl font-bold text-buet-red-dark">Welcome, {user.name}</h1><p className="mt-3 text-neutral-600">Track bookings, download files, and review request status.</p></div><SignOut/></div>{isAdmin(user) && <Link href="/admin" className="mt-5 inline-block font-semibold text-buet-red underline">Open staff review</Link>}<Records bookings={bookings} requests={requests}/></div>;
}
