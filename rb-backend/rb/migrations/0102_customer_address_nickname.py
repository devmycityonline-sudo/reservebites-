from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rb', '0101_customer_profile_photo'),
    ]

    operations = [
        migrations.AddField(
            model_name='customeraddress',
            name='nickname',
            field=models.CharField(
                blank=True,
                default='',
                help_text='Custom name for "Other" addresses (e.g. Mom\'s House).',
                max_length=50,
            ),
        ),
    ]
