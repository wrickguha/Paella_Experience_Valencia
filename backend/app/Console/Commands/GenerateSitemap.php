<?php

namespace App\Console\Commands;

use App\Models\BlogPost;
use Illuminate\Console\Command;

class GenerateSitemap extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'sitemap:generate {--path= : Custom output file path}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Generate XML sitemap with all public pages and published blog posts';

    /**
     * Execute the console command.
     */
    public function handle(): int
    {
        $baseUrl = 'https://speakeasyvalencia.com';
        $today = date('Y-m-d');

        $staticRoutes = [
            ['path' => '/', 'priority' => '1.0', 'changefreq' => 'weekly', 'lastmod' => $today],
            ['path' => '/experience', 'priority' => '0.9', 'changefreq' => 'weekly', 'lastmod' => $today],
            ['path' => '/booking', 'priority' => '0.9', 'changefreq' => 'daily', 'lastmod' => $today],
            ['path' => '/about', 'priority' => '0.8', 'changefreq' => 'monthly', 'lastmod' => $today],
            ['path' => '/testimonials', 'priority' => '0.7', 'changefreq' => 'weekly', 'lastmod' => $today],
            ['path' => '/blog', 'priority' => '0.8', 'changefreq' => 'daily', 'lastmod' => $today],
            ['path' => '/language-tests', 'priority' => '0.8', 'changefreq' => 'monthly', 'lastmod' => $today],
            ['path' => '/contact', 'priority' => '0.7', 'changefreq' => 'monthly', 'lastmod' => $today],
            ['path' => '/privacy-policy', 'priority' => '0.3', 'changefreq' => 'yearly', 'lastmod' => $today],
            ['path' => '/terms-of-service', 'priority' => '0.3', 'changefreq' => 'yearly', 'lastmod' => $today],
            ['path' => '/cookie-policy', 'priority' => '0.3', 'changefreq' => 'yearly', 'lastmod' => $today],
        ];

        $posts = BlogPost::published()
            ->orderBy('updated_at', 'desc')
            ->get(['slug', 'updated_at', 'published_at']);

        $xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n";
        $xml .= "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n";
        $xml .= "  <!-- Core Public Pages -->\n";

        foreach ($staticRoutes as $route) {
            $xml .= "  <url>\n";
            $xml .= "    <loc>{$baseUrl}{$route['path']}</loc>\n";
            $xml .= "    <lastmod>{$route['lastmod']}</lastmod>\n";
            $xml .= "    <changefreq>{$route['changefreq']}</changefreq>\n";
            $xml .= "    <priority>{$route['priority']}</priority>\n";
            $xml .= "  </url>\n";
        }

        $xml .= "\n  <!-- Published Blog Posts -->\n";
        foreach ($posts as $post) {
            $date = $post->updated_at ? $post->updated_at->format('Y-m-d') : ($post->published_at ? $post->published_at->format('Y-m-d') : $today);
            $xml .= "  <url>\n";
            $xml .= "    <loc>{$baseUrl}/blog/{$post->slug}</loc>\n";
            $xml .= "    <lastmod>{$date}</lastmod>\n";
            $xml .= "    <changefreq>monthly</changefreq>\n";
            $xml .= "    <priority>0.7</priority>\n";
            $xml .= "  </url>\n";
        }

        $xml .= "</urlset>\n";

        // Determine destination paths
        $customPath = $this->option('path');
        $destinations = [];

        if ($customPath) {
            $destinations[] = $customPath;
        } else {
            // Write to local frontend public dir if present
            $frontendPublic = base_path('../frontend/public/sitemap.xml');
            if (is_dir(dirname($frontendPublic))) {
                $destinations[] = $frontendPublic;
            }

            // Write to backend public/frontend if present
            $backendFrontend = public_path('frontend/sitemap.xml');
            if (is_dir(dirname($backendFrontend))) {
                $destinations[] = $backendFrontend;
            }

            // Write to backend public/sitemap.xml
            $destinations[] = public_path('sitemap.xml');

            // Write to Hostinger public_html if running on server
            $publicHtml = base_path('../public_html/sitemap.xml');
            if (is_dir(dirname($publicHtml))) {
                $destinations[] = $publicHtml;
            }
        }

        $written = 0;
        foreach (array_unique($destinations) as $dest) {
            $dir = dirname($dest);
            if (!is_dir($dir)) {
                @mkdir($dir, 0755, true);
            }
            if (@file_put_contents($dest, $xml) !== false) {
                $this->info("Generated sitemap: {$dest}");
                $written++;
            }
        }

        $this->info("Sitemap generation completed ({$written} locations updated, " . count($posts) . " blog posts included).");
        return self::SUCCESS;
    }
}
