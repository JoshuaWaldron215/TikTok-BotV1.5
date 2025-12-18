import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Bot, Music, Users, Clock, Terminal, BarChart3, Download, Settings } from "lucide-react";

export default function Home() {
  return (
    <div className="min-h-screen bg-background p-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="text-center space-y-4">
          <div className="flex items-center justify-center gap-3">
            <Bot className="h-12 w-12 text-primary" />
            <h1 className="text-4xl font-bold" data-testid="text-title">TikTok Lead Bot</h1>
          </div>
          <p className="text-muted-foreground text-lg">
            Discord bot for TikTok creator discovery
          </p>
          <Badge variant="secondary" className="text-sm" data-testid="status-badge">
            Backend Service Running
          </Badge>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Music className="h-5 w-5" />
                Sound Management
              </CardTitle>
              <CardDescription>
                Track TikTok sounds for lead discovery
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                <code className="block bg-muted px-3 py-2 rounded-md text-sm">
                  !addsound &lt;url&gt;
                </code>
                <p className="text-sm text-muted-foreground">Add and scrape a sound</p>
              </div>
              <div className="space-y-2">
                <code className="block bg-muted px-3 py-2 rounded-md text-sm">
                  !listsounds
                </code>
                <p className="text-sm text-muted-foreground">View active sounds</p>
              </div>
              <div className="space-y-2">
                <code className="block bg-muted px-3 py-2 rounded-md text-sm">
                  !removesound &lt;id&gt;
                </code>
                <p className="text-sm text-muted-foreground">Stop tracking a sound</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-5 w-5" />
                Analytics
              </CardTitle>
              <CardDescription>
                Track performance and metrics
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                <code className="block bg-muted px-3 py-2 rounded-md text-sm">
                  !stats
                </code>
                <p className="text-sm text-muted-foreground">Daily/weekly lead metrics</p>
              </div>
              <div className="space-y-2">
                <code className="block bg-muted px-3 py-2 rounded-md text-sm">
                  !topsounds
                </code>
                <p className="text-sm text-muted-foreground">Best performing sounds</p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Download className="h-5 w-5" />
                Export & Config
              </CardTitle>
              <CardDescription>
                Data export and settings
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                <code className="block bg-muted px-3 py-2 rounded-md text-sm">
                  !export [period]
                </code>
                <p className="text-sm text-muted-foreground">Export leads (day/week/month)</p>
              </div>
              <div className="space-y-2">
                <code className="block bg-muted px-3 py-2 rounded-md text-sm">
                  !schedule [cron]
                </code>
                <p className="text-sm text-muted-foreground">View/set scrape schedule</p>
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
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm">Max Followers</span>
                <Badge variant="outline">&lt; 150,000</Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm">Min Video Views</span>
                <Badge variant="outline">&gt;= 100,000</Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm">Min Engagement Rate</span>
                <Badge variant="outline">&gt;= 8%</Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm">Video Age</span>
                <Badge variant="outline">Last 7 days</Badge>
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
                Scheduled automation
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm">Default Schedule</span>
                <Badge variant="outline">9 AM & 9 PM</Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm">Deduplication</span>
                <Badge variant="outline">Enabled</Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm">Rate Limiting</span>
                <Badge variant="outline">1s delay</Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm">Max Leads/Run</span>
                <Badge variant="outline">7</Badge>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Settings className="h-5 w-5" />
                High Priority
              </CardTitle>
              <CardDescription>
                Premium lead notifications
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm">Threshold</span>
                <Badge variant="outline">&gt; 15% engagement</Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm">Highlight Color</span>
                <Badge className="bg-yellow-500 text-black">Gold</Badge>
              </div>
              <p className="text-sm text-muted-foreground pt-2">
                High-priority leads are highlighted with gold color and special messaging
              </p>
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
                Type <code className="bg-muted px-2 py-1 rounded">!help</code> in Discord to see all available commands.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
