import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Bot,
  ChefHat,
  MessageSquare,
  PackageSearch,
  RefreshCw,
  Share2,
  Store,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const features = [
  {
    icon: Store,
    title: "A storefront that never closes",
    desc: "Give every customer one branded link to browse your catalogue, check availability, and order whenever it suits them.",
  },
  {
    icon: MessageSquare,
    title: "Answers in plain language",
    desc: "An AI assistant answers product, pack size, price, and stock questions instantly using only your verified catalogue.",
  },
  {
    icon: BadgeCheck,
    title: "Prices and stock you can trust",
    desc: "Keep availability current by hand or import, so customers always see the real numbers instead of guesswork.",
  },
  {
    icon: PackageSearch,
    title: "Help customers find the fit",
    desc: "Shoppers can search by ingredient, use case, or recipe and see exact matches clearly separated from alternatives.",
  },
  {
    icon: RefreshCw,
    title: "From question to order",
    desc: "A conversation or recipe becomes an enquiry in a few clicks, without retyping products or quantities.",
  },
  {
    icon: Sparkles,
    title: "Your brand, your workspace",
    desc: "Each supplier gets a private, branded portal with their own catalogue, customers, and assistant.",
  },
];

const steps = [
  {
    icon: Store,
    title: "Set up your workspace",
    desc: "Add your business details and bring your catalogue in by hand or straight from your website.",
  },
  {
    icon: Share2,
    title: "Share your portal",
    desc: "Send customers your own link. They can browse, ask questions, and place enquiries any time.",
  },
  {
    icon: BadgeCheck,
    title: "Manage every order",
    desc: "Review enquiries, confirm orders, and keep stock up to date from one simple dashboard.",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#F7F2EC] text-[#4B2E2A]">
      <header className="sticky top-0 z-30 border-b border-[#D9C3AE] bg-[#F7F2EC]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#4B2E2A] text-[#F7F2EC]">
              <ChefHat className="h-5 w-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-[#4B2E2A]">BakeSupply AI</span>
              <p className="text-xs text-[#7A4A3A]">Your AI Purchasing Assistant for Bakery Supplies</p>
            </div>
          </Link>

          <nav className="flex items-center gap-3">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Sign in
              </Button>
            </Link>
            <Link href="/suppliers">
              <Button variant="outline" size="sm">
                Find a supplier
              </Button>
            </Link>
            <Link href="/onboarding">
              <Button size="sm">Register Supplier</Button>
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            <div className="space-y-6 lg:col-span-7">
              <Badge variant="accent" className="px-3 py-1 text-xs">
                Built for bakery suppliers
              </Badge>
              <h1 className="text-4xl font-extrabold tracking-tight text-[#4B2E2A] sm:text-5xl">
                Turn your bakery catalogue into a sales assistant that never clocks off.
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-[#7A4A3A] sm:text-lg">
                BakeSupply AI gives your customers one branded place to find products, check real
                availability, and order from you — while an AI assistant answers their questions
                instantly, using only the details you have verified.
              </p>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link href="/onboarding">
                  <Button size="lg">
                    Register Supplier
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/suppliers">
                  <Button variant="secondary" size="lg">
                    I&apos;m a bakery
                  </Button>
                </Link>
                <Link href="/s/artisan-cocoa">
                  <Button variant="outline" size="lg">
                    See a live portal
                  </Button>
                </Link>
              </div>

              <p className="text-xs text-[#7A4A3A]">
                No credit card required. Set up your workspace in minutes.
              </p>
            </div>

            <div className="lg:col-span-5">
              <Card className="overflow-hidden border-[#D9C3AE] bg-[#F7F2EC] shadow-sm">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 border-b border-[#D9C3AE] bg-[#E9D8C6]/60">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#4B2E2A] text-[#F7F2EC]">
                      <Bot className="h-4 w-4" />
                    </div>
                    <div>
                      <CardTitle className="text-sm">Artisan Cocoa Assistant</CardTitle>
                      <CardDescription className="text-xs">Online now</CardDescription>
                    </div>
                  </div>
                  <Badge variant="accent" className="text-[10px]">
                    Live preview
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-3 pt-5">
                  <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-[#4B2E2A] px-4 py-3 text-sm text-[#F7F2EC]">
                    Do you have 70% dark chocolate for cake coating? I need 2 bags by Friday.
                  </div>
                  <div className="max-w-[92%] space-y-2 rounded-2xl rounded-bl-sm border border-[#D9C3AE] bg-[#FBF7F2] px-4 py-3 text-sm text-[#4B2E2A]">
                    <p>
                      Yes — our 70% Dark Couverture comes in 2.5 kg bags at $44.50 each. It is in
                      stock and available for next-day delivery.
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <Badge variant="outline" className="text-[10px]">
                        In stock
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        2.5 kg bag
                      </Badge>
                      <Badge variant="outline" className="text-[10px]">
                        $44.50
                      </Badge>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        <section className="border-t border-[#D9C3AE] bg-[#FBF7F2] py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-10 max-w-2xl">
              <h2 className="text-2xl font-bold text-[#4B2E2A]">One platform, two ways to use it</h2>
              <p className="mt-1 text-sm text-[#7A4A3A]">
                Whether you sell supplies or source them for your own bakery, you get a dedicated
                space.
              </p>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <Card className="bg-[#F7F2EC]">
                <CardHeader>
                  <Badge variant="accent" className="w-fit text-[10px]">
                    For suppliers
                  </Badge>
                  <CardTitle className="text-lg">I sell bakery supplies</CardTitle>
                  <CardDescription>
                    Publish your catalogue, keep stock current, and let your AI assistant answer
                    customer questions around the clock.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="mb-5 space-y-2 text-sm text-[#7A4A3A]">
                    <li>&bull; Your own branded customer portal</li>
                    <li>&bull; Catalogue, inventory, enquiries, and orders in one dashboard</li>
                    <li>&bull; An AI assistant trained on your verified products</li>
                  </ul>
                  <Link href="/onboarding">
                    <Button>
                      Register Supplier
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>

              <Card className="bg-[#F7F2EC]">
                <CardHeader>
                  <Badge variant="secondary" className="w-fit text-[10px]">
                    For bakeries
                  </Badge>
                  <CardTitle className="text-lg">I buy for my bakery</CardTitle>
                  <CardDescription>
                    Find your supplier, create a bakery account, and get instant answers on
                    products, pack sizes, prices, and stock.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ul className="mb-5 space-y-2 text-sm text-[#7A4A3A]">
                    <li>&bull; Browse your supplier&apos;s approved catalogue</li>
                    <li>&bull; Ask the AI assistant in plain language</li>
                    <li>&bull; Turn a conversation into an enquiry in a few clicks</li>
                  </ul>
                  <Link href="/suppliers">
                    <Button variant="secondary">
                      Find a supplier
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        <section className="border-t border-[#D9C3AE] bg-[#E9D8C6]/45 py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-10 max-w-2xl">
              <h2 className="text-2xl font-bold text-[#4B2E2A]">
                Everything your customers need to buy from you
              </h2>
              <p className="mt-1 text-sm text-[#7A4A3A]">
                One simple place for your catalogue, availability, and the questions that slow down
                an order.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((item) => (
                <Card key={item.title} className="bg-[#F7F2EC]">
                  <CardHeader>
                    <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-lg bg-[#4B2E2A] text-[#F7F2EC]">
                      <item.icon className="h-4 w-4" />
                    </div>
                    <CardTitle className="text-base">{item.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-[#7A4A3A]">{item.desc}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="mb-10 max-w-2xl">
            <h2 className="text-2xl font-bold text-[#4B2E2A]">Live in three simple steps</h2>
            <p className="mt-1 text-sm text-[#7A4A3A]">
              Get your portal in front of customers without a website project.
            </p>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {steps.map((step, index) => (
              <Card key={step.title} className="bg-[#F7F2EC]">
                <CardHeader>
                  <div className="mb-2 flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#B98B6A] text-[#4B2E2A]">
                      <step.icon className="h-4 w-4" />
                    </div>
                    <span className="text-xs font-semibold text-[#7A4A3A]">Step {index + 1}</span>
                  </div>
                  <CardTitle className="text-base">{step.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-[#7A4A3A]">{step.desc}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        <section className="border-t border-[#D9C3AE] bg-[#4B2E2A] py-14 text-[#F7F2EC]">
          <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center lg:px-8">
            <div className="max-w-xl">
              <h2 className="text-2xl font-bold">Ready to give your customers a better way to order?</h2>
              <p className="mt-2 text-sm text-[#E9D8C6]">
                Set up your supplier workspace and share your portal today.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/onboarding">
                <Button variant="accent" size="lg">
                  Register Supplier
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/s/artisan-cocoa">
                <Button
                  variant="outline"
                  size="lg"
                  className="border-[#E9D8C6] bg-transparent text-[#F7F2EC] hover:bg-[#3A221F]"
                >
                  See a live portal
                </Button>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#D9C3AE] bg-[#4B2E2A] py-6 text-[#E9D8C6]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-xs sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <ChefHat className="h-4 w-4 text-[#B98B6A]" />
            <span>BakeSupply AI — Smarter purchasing for bakeries and their suppliers.</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/login" className="hover:text-[#F7F2EC]">
              Sign in
            </Link>
            <Link href="/onboarding" className="hover:text-[#F7F2EC]">
              Register Supplier
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
