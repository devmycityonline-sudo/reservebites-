from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0056_cart_service_type_expansion'),
    ]

    operations = [
        migrations.CreateModel(
            name='RestaurantFavorite',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('restaurant', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='favorited_by', to='rb.restaurant')),
                ('user', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='restaurant_favorites', to='rb.user')),
            ],
            options={
                'db_table': 'restaurant_favorites',
                'ordering': ['-created_at'],
            },
        ),
        migrations.AddConstraint(
            model_name='restaurantfavorite',
            constraint=models.UniqueConstraint(fields=('user', 'restaurant'), name='uniq_user_restaurant_favorite'),
        ),
    ]
