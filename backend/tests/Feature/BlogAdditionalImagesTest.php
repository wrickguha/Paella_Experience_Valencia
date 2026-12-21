<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class BlogAdditionalImagesTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_manage_multiple_article_images_and_the_public_api_exposes_them(): void
    {
        Storage::fake('public');
        $this->actingAs(User::factory()->create(['role' => 'admin']), 'sanctum');

        $response = $this->post('/api/admin/blog/posts', [
            'title_en' => 'Image gallery test',
            'slug' => 'image-gallery-test',
            'content_en' => 'Article content',
            'author_name' => 'Test Author',
            'author_role' => 'Test Role',
            'is_published' => '1',
            'additional_images' => [
                UploadedFile::fake()->create('first.jpg', 10, 'image/jpeg'),
                UploadedFile::fake()->create('second.jpg', 10, 'image/jpeg'),
            ],
        ]);

        $response->assertCreated();
        $paths = $response->json('data.additional_images');
        $this->assertCount(2, $paths);
        Storage::disk('public')->assertExists($paths[0]);
        Storage::disk('public')->assertExists($paths[1]);

        $this->getJson('/api/blog/image-gallery-test')
            ->assertOk()
            ->assertJsonCount(2, 'data.post.additional_images')
            ->assertJsonFragment(['additional_images' => [
                asset('storage/' . $paths[0]),
                asset('storage/' . $paths[1]),
            ]]);

        $this->post("/api/admin/blog/posts/{$response->json('data.id')}", [
            'title_en' => 'Image gallery test',
            'slug' => 'image-gallery-test',
            'content_en' => 'Article content',
            'author_name' => 'Test Author',
            'author_role' => 'Test Role',
            'remove_additional_images' => [$paths[0]],
            'additional_images' => [UploadedFile::fake()->create('third.jpg', 10, 'image/jpeg')],
        ])->assertOk();

        Storage::disk('public')->assertMissing($paths[0]);
        $updatedImages = $this->getJson('/api/admin/blog/posts')
            ->assertOk()
            ->json('data.0.additional_images');
        $this->assertCount(2, $updatedImages);
    }

    public function test_admin_cannot_upload_non_image_article_gallery_files(): void
    {
        Storage::fake('public');
        $this->actingAs(User::factory()->create(['role' => 'admin']), 'sanctum');

        $this->withHeader('Accept', 'application/json')
            ->post('/api/admin/blog/posts', [
                'title_en' => 'Invalid gallery image',
                'content_en' => 'Article content',
                'additional_images' => [UploadedFile::fake()->create('notes.txt', 1, 'text/plain')],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('additional_images.0');
    }
}
