import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Bot, Music, Users, Clock, Terminal } from "lucide-react";

export default function Home() {
  return (
    <div className="min-h-screen bg-background p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="text-center space-y-4">
          <div className="flex items-center justify-center gap-3">
            <Bot className="h-12 w-12 text-primary" />
            <h1 className="text-4xl font-bold">TikTok Lead Bot</h1>
          </div>
          <p className="text-muted-foreground text-lg">
            Discord bot for TikTok creator discovery
          </p>
          <Badge variant="secondary" className="text-sm">
            Backend Service Running
          </Badge>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Terminal className="h-5 w-5" />
                Discord Commands
              </CardTitle>
              <CardDescription>
                Available commands in your Discord server
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <code className="block bg-muted px-3 py-2 rounded-md text-sm">
                  !addsound &lt;tiktok_sound_url&gt;
                </code>
                <p className="text-sm text-muted-foreground">
                  Add a TikTok sound to track and immediately scrape for qualified creators
                </p>
              </div>
              <div className="space-y-2">
                <code className="block bg-muted px-3 py-2 rounded-md text-sm">
                  !listsounds
                </code>
                <p className="text-sm text-muted-foreground">
                  List all active sounds being tracked
                </p>
              </div>
              <div className="space-y-2">
                <code className="block bg-muted px-3 py-2 rounded-md text-sm">
                  !removesound &lt;id or url&gt;
                </code>
                <p className="text-sm text-muted-foreground">
                  Stop tracking a sound (marks as inactive)
                </p>
              </div>
              <div className="space-y-2">
                <code className="block bg-muted px-3 py-2 rounded-md text-sm">
                  !help
                </code>
                <p className="text-sm text-muted-foreground">
                  Show available commands
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="h-5 w-5" />
                Lead Filters
              </CardTitle>
              <CardDescription>
                Qualification criteria for creators
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm">Max Followers</span>
                <Badge variant="outline">&lt; 150,000</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm">Min Video Views</span>
                <Badge variant="outline">&gt;= 100,000</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm">Min Engagement Rate</span>
                <Badge variant="outline">&gt;= 8%</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm">Video Age</span>
                <Badge variant="outline">Last 7 days</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm">Leads Per Run</span>
                <Badge variant="outline">Max 7</Badge>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Clock className="h-5 w-5" />
                Auto Scraping
              </CardTitle>
              <CardDescription>
                Scheduled automation settings
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm">Schedule</span>
                <Badge variant="outline">9 AM & 9 PM daily</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm">Mode</span>
                <Badge variant="outline">All active sounds</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm">Deduplication</span>
                <Badge variant="outline">Enabled</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm">Rate Limiting</span>
                <Badge variant="outline">1s between posts</Badge>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Music className="h-5 w-5" />
                How It Works
              </CardTitle>
              <CardDescription>
                Creator discovery workflow
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-muted-foreground">
              <p>1. Add TikTok sounds you want to track using Discord commands</p>
              <p>2. Bot scrapes videos using those sounds via Apify</p>
              <p>3. Creators are filtered based on strict qualification criteria</p>
              <p>4. Top leads are posted to your Discord channel with stats</p>
              <p>5. Auto-scraping runs twice daily for continuous discovery</p>
            </CardContent>
          </Card>
        </div>

        <Card className="bg-muted/50">
          <CardContent className="pt-6">
            <div className="text-center space-y-2">
              <p className="text-sm text-muted-foreground">
                This is a backend service. All interaction happens through Discord.
              </p>
              <p className="text-sm text-muted-foreground">
                Make sure your Discord bot is configured with the correct token and channel ID.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
