<?php

namespace Tests\Feature;

use App\Models\ExperienceCategory;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class LocationGalleryMediaTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_upload_a_video_to_a_location_gallery(): void
    {
        Storage::fake('public');
        $category = $this->authenticateAdminAndCreateCategory();

        $response = $this->post('/api/admin/locations', [
            'name_en' => 'Valencia Kitchen',
            'category_id' => $category->id,
            'gallery' => [UploadedFile::fake()->create('kitchen-tour.mp4', 128, 'video/mp4')],
        ]);

        $response->assertCreated();
        $path = $response->json('images.0.image');

        $this->assertStringStartsWith('locations/gallery/', $path);
        $this->assertStringEndsWith('.mp4', $path);
        Storage::disk('public')->assertExists($path);
    }

    public function test_admin_cannot_upload_an_unsupported_gallery_file(): void
    {
        Storage::fake('public');
        $category = $this->authenticateAdminAndCreateCategory();

        $this->withHeader('Accept', 'application/json')
            ->post('/api/admin/locations', [
            'name_en' => 'Valencia Kitchen',
            'category_id' => $category->id,
            'gallery' => [UploadedFile::fake()->create('notes.txt', 1, 'text/plain')],
        ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('gallery.0');
    }

    private function authenticateAdminAndCreateCategory(): ExperienceCategory
    {
        $this->actingAs(User::factory()->create(['role' => 'admin']), 'sanctum');

        return ExperienceCategory::create([
            'name_en' => 'Cooking',
            'name_es' => 'Cocina',
            'slug' => 'cooking',
            'sort_order' => 1,
            'is_active' => true,
        ]);
    }
}
